# Tabs implementation contract

Status: **DRAFT revision 0, written by the assigned worker. Not frozen.** The orchestrator freezes this file, records its hash and then tells the worker to implement. Everything marked **PROPOSAL (P-n)**, **SIMULATION**, **ISSUE (T-nn)** or **source difference (SD-n)** needs an orchestrator decision; the worker cannot approve its own omissions (section 13).

Reading order: sections 1 to 4 describe Tabs as a component: what it is, the markup, the options and events, and how every source member maps. Section 5 defines the value channels. Section 6 is the interaction contract (press, keyboard, focus, links, panels, presence, lazy mounting, indicator), written as decision tables so the machines in section 8 can be checked against it. Section 7 gives DOM ownership, section 8 the state machines, sections 9 and 10 the public projections and resources. Section 11 is the acceptance matrix. Sections 12 and 13 are the assignment boundary and the register of differences, proposals, issues and breaking changes.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `tabs`, Tabs |
| Owned parts | `Tabs`, `TabList`, `Tab`, `TabPanels`, `TabPanel`. Keel markup parts: root (`ui-tabs`), `list`, `tab`, `panel`, and optional `panels` (grouping only, no behaviour). The source's `SelectionIndicator` is not in the assignment's part list; the brief's TABS-010 needs one, so this contract adds an optional Keel part `indicator` (proposal P-2) |
| Capabilities | K01 (native button and link activation), K04 (focus observation through `focusin`/`focusout`; the modality service is not needed), K05 (roving focus), K06 (keyboard and composition policy, typeahead), K07 (controlled and uncontrolled value channel), K08 (stable collection identity), K09 (single selection policy and fallback), K24 (presence), K28 (attachment lifecycle), K29 (public state projection) |
| Tag, entries | `ui-tabs`; browser entry `/build/elements/tabs.js`; direct attachment `/build/behaviours/tabs.js` |
| Implementation level | 4 (composite interaction). Tab and panel elements stay native (`button`, `a[href]`, any host element for a panel). Level 5 is not used: lazy mounting is a host-renderer boundary (section 6.9), not a renderer in this controller |
| Contract revision, hash | revision 0, hash `null` (set at freeze) |
| Target repository base | `9a36016c8dfcaba480860f5a4f8887f9db0d65c9`, branch `comp/tabs` |
| Integrated dependencies | none beyond the shared foundation (`src/internal/*`, `src/elements/base.ts`). The frozen ListBox contract supplies the shared collection vocabulary (decision D-046) |
| Pinned Adobe source | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Shared rules hash | `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract hash | `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions hash | `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief hash | `0ad613260379ce1401f7d7c4cf8c384b2a8a3a68591480afa9ab47fccf96b45a` |
| Source slice | `packages/design-system/docs/implementation/slices/tabs.json` (53 records, 412 field entries) |
| Test port, output | 43243, `test-results/tabs` |

Source files read for this contract (all at the pinned commit, under `packages/`): `react-aria-components/src/Tabs.tsx`, `SelectionIndicator.tsx`, `react-aria/src/tabs/useTabList.ts`, `useTab.ts`, `useTabPanel.ts`, `TabsKeyboardDelegate.ts`, `utils.ts`, `react-aria/src/selection/useSelectableItem.ts`, `useSelectableCollection.ts`, `react-aria/src/focus/useHasTabbableChild.ts`, `react-aria/src/utils/animation.ts`, `react-stately/src/tabs/useTabListState.ts`. Audit chapters: "### Tabs", "Shared collection contract" and "SharedElementTransition and SelectionIndicator". Not read: `openLink.tsx` and `SharedElementTransition.tsx` in detail; this contract relies on the audit's description of them and says so where it matters (SD-6, P-2).

Where Keel differs from the source, section 13 says so. Repository code read: `src/behaviours/tabs/index.ts`, `src/elements/tabs.ts`, `src/react/tabs.tsx`, the Tabs section of `docs/contracts.md`, and the Tabs rules in `src/styles/advanced.css` that the preserved CSS relies on.

### 1.1 What is being built, in one paragraph

Tabs is a light-DOM enhancement of a host-rendered tab list and its panels. The host owns the markup, the content and each tab's stable `data-ui-key`; the controller owns the ARIA roles and states, the roving tab stop, the selection value channel, keyboard and pointer interaction, link-tab activation, the visibility and inertness of panels, and the presence phases of panels while they enter and leave. It never fetches, routes, creates or removes host content. A selection change is a request (`ui-value-request`), a link activation is a notification (`ui-action`), and a request to mount or unmount panels is a descriptor (`ui-view-change`) that the host renders. It replaces the narrow existing Tabs controller; the markup that controller accepted stays accepted (section 2.7).

Follow the data once. The user presses a tab (or a key). The shared press service reports one native activation with the input kind. The controller turns that into one `ui-value-request` carrying the tab's key. If the value is controlled the host decides, by assigning `.options.value` (or the `value` attribute); if it is uncontrolled and nobody cancels the event, the controller commits. A commit writes `aria-selected`, the roving tab stop and the visible panel, then emits `ui-value-change`. The outgoing panel stays visible but inert while its exit animations run; it is hidden when they finish. Nothing waits for animation to decide which tab is selected.

### 1.2 Evidence kinds used in this contract

Every acceptance row carries one of these labels and the report must repeat them. Playwright cannot produce physical touch, an operating-system IME or assistive technology; those are named gaps, not passes.

| Label | Meaning |
| --- | --- |
| `real` | Trusted Playwright input (`keyboard`, `mouse`, `touchscreen`) or native browser behaviour. The page does not dispatch the input events. Pointer cases use `pointerPress` and `pointerPressAt` from `tests/browser/support/input.js` (decision D-047); keyboard is preferred wherever a requirement is not about the pointer. |
| `sim-pointer` | **SIMULATION.** Constructed `PointerEvent`/`MouseEvent` sequences (touch, pen, a cancelled pointer, a click carrying modifier keys) dispatched from page code. Real handlers run; the events are untrusted. Used only where Playwright cannot generate the input in that engine. |
| `sim-ime` | **SIMULATION.** `KeyboardEvent`s with `isComposing: true`, `keyCode: 229` or `key: 'Process'`. Proves the composition guard, not an operating-system IME. |
| `animation` | The case holds real Web Animations (`element.animate`) that it starts itself on a panel and finishes or cancels at a chosen moment. The page clock is not involved (animation timelines are not driven by the controlled clock). Hosts normally use CSS; the controller reads the same `getAnimations()` list either way. |
| `host-render` | **SIMULATION of a renderer.** A spec-defined host function that reacts to `ui-view-change` by adding or removing panel elements and then calls `refresh({viewRevision})`. It proves what Tabs requires of a renderer, not a framework. |
| `geometry` | The case measures the real unstyled layout at run time and derives its expectation from the measurement. The fixture asserts its layout guard first and fails, rather than skips, if the guard fails. |
| `clock` | Uses the file's controlled clock (`suite.advance`). Combined with another label. |
| `unit` | A pure exported function called inside the page with literal arguments. |
| `static` | A static check of source or build (type-check of the React adapter). Not browser evidence; the report lists it separately. |

### 1.3 Behaviour and appearance

Behaviour (this phase): roles, relationships, focus, selection, activation, panel visibility and inertness, presence phases, descriptor protocol, and the **measured geometry** of the selected tab (P-2). Appearance (not this phase): the indicator's colour, shape, animation and transition; panel enter and exit animation (the host authors CSS keyed on `data-ui-transition`); selected-tab font weight and the `data-label` width reservation (preserved CSS, section 7.4); hover and focus rings (`:hover`, `:focus-visible`); the source's `--tab-panel-width`/`--tab-panel-height` size animation (SD-9, excluded). The controller writes no colour, font, border, transform or layout style (section 7.5).

## 2. Public anatomy

### 2.1 Element form

```html
<ui-tabs default-value="general" activation="manual" orientation="horizontal">
  <div data-ui-part="list" aria-label="Settings">
    <button type="button" id="tab-general" data-ui-part="tab" data-ui-key="general">General</button>
    <button type="button" id="tab-billing" data-ui-part="tab" data-ui-key="billing">Billing</button>
    <button type="button" id="tab-team" data-ui-part="tab" data-ui-key="team" data-ui-disabled>Team</button>
    <span data-ui-part="indicator"></span>
  </div>
  <div data-ui-part="panels">
    <section id="panel-general" data-ui-part="panel" data-ui-key="general">General settings</section>
    <section id="panel-billing" data-ui-part="panel" data-ui-key="billing">Billing settings</section>
    <section id="panel-team" data-ui-part="panel" data-ui-key="team">Team settings</section>
  </div>
</ui-tabs>
```

The `ui-tabs` element is the root. The controller writes `role="tablist"` on `list`, `role="tab"` on every `tab`, `role="tabpanel"` on every `panel`. The host does not write those roles (a host-written role is overwritten and restored on destroy; section 7). `id`s are optional: a missing tab or panel `id` is generated (section 2.6). A `tab` is a native `<button type="button">` or an `<a href>`; always write `type="button"` on buttons, because a tab inside a `<form>` would otherwise submit it.

```js
import '/build/elements/tabs.js';

const tabs = document.querySelector('ui-tabs');
tabs.options = {
  value: 'billing',                // controlled; omit it (undefined) for uncontrolled
  activation: 'automatic',         // 'manual' is the default (decision D-019)
  disabledKeys: ['team'],
  shouldFocusWrap: true,
};
tabs.addEventListener('ui-value-request', (event) => {
  // event.detail = { value: 'team', reason: 'pointer' | 'keyboard' | ... | 'focus', originalEvent }
  tabs.options = { ...tabs.options, value: event.detail.value };   // accept: assign a new snapshot
  // event.preventDefault() refuses an UNCONTROLLED request; a controlled tabs just waits for the host
});
tabs.addEventListener('ui-value-change', (event) => save(event.detail.value));
tabs.addEventListener('ui-action', (event) => route(event.detail.href));   // link tabs only
```

Host rendering of a dynamic tab set needs no descriptor protocol: the host adds, removes, reorders, renames or disables `tab` and `panel` elements with ordinary DOM operations. The element base batches the mutations (one microtask) and calls `refresh()`, which rescans keys, repairs focus and selection and projects. A host that must act in the same task calls `tabs.refresh()` afterwards. Only lazy panel mounting uses the descriptor protocol (2.2).

### 2.2 Lazy panels: the host-renderer form

`panel-mount="selected"` (or `panelMount: 'selected'`) tells Tabs that the host will mount only the panels it is asked to. Tabs then publishes a read-only descriptor (3.5) in a non-cancelable `ui-view-change` event; the host renders it with plain DOM operations and acknowledges with `refresh({viewRevision})`.

```js
const tabs = document.querySelector('ui-tabs');          // panel-mount="selected"
const content = { general: () => '<p>General</p><input name="note">', billing: () => '<p>Billing</p>' };

function render(view, revision) {
  const host = tabs.querySelector('[data-ui-part="panels"]');
  for (const { key, mount } of view.panels) {
    const existing = host.querySelector(`[data-ui-part="panel"][data-ui-key="${key}"]`);
    if (mount && !existing) {
      const panel = document.createElement('section');
      panel.setAttribute('data-ui-part', 'panel');
      panel.setAttribute('data-ui-key', key);
      panel.innerHTML = content[key]();
      host.append(panel);
    } else if (!mount && existing) existing.remove();
  }
  tabs.refresh({ viewRevision: revision });              // acknowledges this descriptor
}
tabs.addEventListener('ui-view-change', (event) => render(event.detail.view, event.detail.revision));
```

A panel that is `mount: true` but `phase: 'exiting'` must stay in the DOM until a later descriptor says `mount: false`. A panel the host removes sooner is tolerated (section 6.9). Local state in an unmounted panel is lost; local state in a retained or force-mounted panel is preserved. That difference is the point of the mode.

### 2.3 Direct attachment form

```js
import { attachTabs } from '/build/behaviours/tabs.js';

const handle = attachTabs(document.querySelector('#plain-root'), {
  defaultValue: 'general',
  activation: 'automatic',
  onValueChange: (request) => request.value !== 'team',   // false refuses (uncontrolled only)
  onValueCommit: (change) => save(change.value),
  onAction: (detail) => route(detail.href),
});
handle.update({ activation: 'manual', defaultValue: 'billing' });   // a complete snapshot; omitted fields revert
handle.focusKey('billing');                                         // command
handle.refresh();                                                   // reconcile DOM changes now
handle.refresh({ viewRevision: 3 });                                // acknowledge a view descriptor
handle.destroy();                                                   // idempotent
```

`attachTabs` requires a connected root and rejects a second attachment of the same behaviour on the same root (`Error: tabs is already attached`, from `lifetime`). The behaviour module has no top-level `window`, `document` or `HTMLElement` use and no registration. `attachTabs` returns the existing handle shape plus the legacy `getState()` (section 3.3).

### 2.4 Parts and selectors

All selectors are instance-scoped (`owned`, `part`, `optionalPart` from `controller.ts`): a part inside a nested instance root (`[data-ui-root]` or any `ui-*` descendant) belongs to that nested instance and is invisible to this Tabs.

| Part | Selector | Required | Repeated | Rules |
| --- | --- | --- | --- | --- |
| Root | the `ui-tabs` element, or the connected element passed to `attachTabs` | yes | no | Receives the focus and keyboard listeners' scope, orientation and state projections. `data-ui-root="tabs"` is written by the lifetime. |
| `list` | `[data-ui-part="list"]` | yes, exactly one | no | The tablist. Receives `role="tablist"`, `aria-orientation`, the delegated `focusin`, `focusout`, `keydown`, `keyup` and `mousedown` listeners. Its accessible name (`aria-label` or `aria-labelledby`) is host-owned. More than one `list` part is invalid (2.5). |
| `tab` | `[data-ui-part="tab"]` | no | any number (zero is valid: the empty state) | Must be a descendant of `list`, and be a `<button>` or an `<a href>` (2.5). `data-ui-key` required, non-empty, unique among tabs; the legacy `data-ui-value` is accepted as an alias (2.7). Text label for typeahead: `data-ui-text` if present, else normalised text content. Disabled signals: section 6.1. |
| `panel` | `[data-ui-part="panel"]` | no | any number | `data-ui-key` (alias `data-ui-value`) required, non-empty, unique among panels. Associated with the tab of the same key. A panel with no matching tab is an orphan: always hidden and inert, never selected. A tab with no matching panel is valid (the panel is not rendered): it is not an error and its `aria-controls` is omitted. |
| `panels` | `[data-ui-part="panels"]` | no | any number | A host grouping container. Tabs reads and writes nothing on it (it is the source's `TabPanels`; SD-9). Accepted and ignored so that markup mirrors the source's anatomy. |
| `indicator` | `[data-ui-part="indicator"]` | no | at most one | Optional measured-geometry target (P-2, section 6.10). Tabs writes four custom properties on it and nothing else. Typically a child of `list`, but any descendant of the root works. |

### 2.5 Invalid structure, identity and what happens

- **No `list` part, or two or more**: the element waits (no list: `data-ui-ready="false"`, parts incomplete) or fails (two lists: `TabsStructureError`, a subclass of `CollectionError`). Direct attachment throws and leaves no lifetime behind.
- **Missing, empty or duplicate `data-ui-key` (or `data-ui-value`)** on a `tab` or on a `panel`: invalid input (`CollectionError`, naming the key; duplicates are checked among tabs and among panels separately). Direct attachment throws. The element reports it with `reportError`, stays `data-ui-ready="false"` and retries on any subtree change, `.options` assignment or attribute change (decision D-025).
- **A `tab` outside `list`, a tab that is neither `<button>` nor `<a href>`** (an `<a>` without `href`, a `div`, an `input`): `TabsStructureError`. Reason: a `div` tab has no native keyboard activation, and the controller adds none (K01).
- **Dynamic invalidity** (a key becomes duplicate or empty, a tab loses its `href`, after a successful attach): the controller does not throw out of the element's microtask. It reports once per distinct message with `reportError`, keeps the last valid collection snapshot (so focus, selection and the tab stop stay coherent), skips the invalid elements' projections and recovers on the first refresh that finds valid input. `data-ui-ready` stays `true` (it describes attachment, not content).
- **Keys are strings.** A host passing numbers in options is coerced with `String(key)`; a value that is neither string nor number is a `TypeError`. `1` and `'1'` are one key. Markup keys are always strings.
- **Zero tabs is valid.** `ui-tabs` with only a `list` is ready, selects nothing, shows the root token `empty` (section 9) and recovers when tabs arrive.
- **Required structure** for the element (`structure()`): the single `list` element. Replacing it destroys the attachment and creates a new one (an uncontrolled selection is then re-derived from `defaultValue` and the fallback, because the element base preserves values only across disconnect; TABS-013). Tabs, panels, indicator and `panels` never reattach.

### 2.6 Identifiers and relationships

- Host-supplied `id`s on tabs and panels are preserved and used. A missing `id` is generated with `generateId(document, 'tabs')` (`ui-tabs-<n>`, document-unique, skipping IDs in use) and written through `life.attr`, so destroy removes it (decision D-024). Two neighbouring tab sets in one document never share a generated ID.
- A tab with a matching present panel gets `aria-controls="<panel id>"`; a panel with a matching present tab gets `aria-labelledby="<tab id>"`. A missing counterpart means the attribute is omitted (never a dangling reference). Every tab with a present panel carries `aria-controls`, not only the selected one (SD-3: the source writes it on the selected tab only; the preserved Keel markup writes it on all).
- If a host changes an `id` after attach, the next refresh (the base observes `id`) rewrites the dependants. Relationships follow keys, never array position (K08).

### 2.7 Legacy markup that stays valid

The existing controller accepted this markup, and it still works unchanged: `data-ui-value` instead of `data-ui-key` on tabs and panels (`data-ui-key` wins when both are present and differ), tabs and panels with host `id`s, and `data-ui-gated` tabs (a native-`disabled` button whose real disabled state is `data-ui-disabled="true"|"false"`; section 6.1). The React adapter renders exactly that markup (13.6).

## 3. Public options, attributes, commands and events

### 3.1 Options (`TabsOptions`)

All options are optional. `update(options)` replaces the complete snapshot; an omitted field reverts to its default. Notification callbacks (`onValueChange`, `onValueCommit`, `onAction`, `onViewChange`) exist only on direct attachment; the element replaces them with the events in 3.4.

| Option | Attribute | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `value` | `value` | `string \| number \| null \| undefined` | `undefined` | Controlled selection (source `selectedKey`). Defined (including `null`) at first attachment selects controlled mode, fixed for the attachment. `null` and a key that matches no tab mean "nothing selected". The attribute `value=""` is a controlled value that matches no tab. |
| `defaultValue` | `default-value` | `string \| number \| null` | `null` | Uncontrolled initial selection (source `defaultSelectedKey`). Applied once per attachment (including after reconnect through `preserve`), ignored when `value` is defined, never applied by `update()`. `null` means "no preference": the fallback of 5.2 applies. |
| `activation` | `activation` | `'manual' \| 'automatic'` | `'manual'` | Source `keyboardActivation`; the default differs from the source (`'automatic'`) by decision D-019 (SD-2). The existing Keel option name is kept. |
| `orientation` | `orientation` | `'horizontal' \| 'vertical'` | `'horizontal'` | Source default. |
| `disabled` | `disabled` | boolean | `false` | Source `isDisabled` (whole tab list). Every tab becomes disabled; the selection is kept and shown. |
| `disabledKeys` | none | `Iterable<string \| number>` | empty | Source `disabledKeys`. |
| `shouldFocusWrap` | none | boolean | `true` | Source default. No attribute exists: the element base can only express a boolean attribute that defaults to false (ISSUE T-10 records this). |
| `panelMount` | `panel-mount` | `'retained' \| 'selected'` | `'retained'` | `retained`: the host keeps every panel mounted and Tabs hides and inerts the inactive ones (existing Keel behaviour). `selected`: lazy; Tabs publishes the descriptor of 3.5 and tolerates missing panels (SD-4). |
| `forceMountKeys` | none | `Iterable<string \| number>` | empty | Source `TabPanel.shouldForceMount`, expressed as a set of keys because an unmounted panel has no element to carry an attribute (SD-5). Only meaningful with `panelMount: 'selected'`: those panels stay `mount: true` while inactive. |
| `onValueChange(request)` | element: `ui-value-request` | `(request: TabsRequest) => boolean \| void` | none | Returning `false` refuses an uncontrolled commit. |
| `onValueCommit(change)` | element: `ui-value-change` | `(change: TabsChange) => void` | none | After an accepted change (and after a recovery commit, ISSUE T-03). |
| `onAction(detail)` | element: `ui-action` | `(detail: TabsActionDetail) => void` | none | Link tabs only. |
| `onViewChange(detail)` | element: `ui-view-change` | `(detail: TabsViewChange) => void` | none | Only when `panelMount` is `'selected'`. |

```ts
export type TabKey = string | number;
export type TabsReason = 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual' | 'focus';

export interface TabsOptions {
  value?: TabKey | null;
  defaultValue?: TabKey | null;
  activation?: 'manual' | 'automatic';
  orientation?: 'horizontal' | 'vertical';
  disabled?: boolean;
  disabledKeys?: Iterable<TabKey>;
  shouldFocusWrap?: boolean;
  panelMount?: 'retained' | 'selected';
  forceMountKeys?: Iterable<TabKey>;
  onValueChange?: ChangeHandler<TabsRequest>;
  onValueCommit?: (change: TabsChange) => void;
  onAction?: (detail: TabsActionDetail) => void;
  onViewChange?: (detail: TabsViewChange) => void;
}
```

Iterable options (`disabledKeys`, `forceMountKeys`) are read once, when the snapshot is applied; mutating the original `Set` afterwards has no effect until the next `update`.

Validation (identical for `attachTabs`, `update` and the element): an invalid enum value, a `value`, `defaultValue`, `disabledKeys` or `forceMountKeys` entry that is neither string nor number (null is allowed for the two scalars only), or a control-mode switch throws `TypeError` and leaves state unchanged (disposition `rejected`). An element reports the same error to the caller of the `.options` setter or attribute change (decision D-038).

### 3.2 Attributes and precedence

Scalar attributes in the table map to one option field each. Precedence, as the base implements it: explicit `.options` field, then attribute, then default; a later attribute change updates its field; a later `.options` assignment is a new complete snapshot. Booleans use presence (`disabled="false"` is still present). An attribute with an invalid enum value is ignored (the default applies). Removing the `value` attribute from a controlled element would switch the control mode, so the update is refused (the error reaches the caller of `removeAttribute` through the base, decision D-038) and the previous snapshot stays in force.

The element declares `observedSubtreeAttributes = ['data-ui-text', 'data-ui-disabled', 'data-ui-gated', 'aria-disabled', 'href']`, so a host changing a tab's label, disabled signals or link target is reconciled. The base already observes `id`, `disabled`, `data-ui-part`, `data-ui-key`, `data-ui-value`. The controller does not observe attributes it writes (`role`, `aria-selected`, `aria-controls`, `tabindex`, `hidden`, `inert`, `data-ui-state`, `data-ui-transition`), with the one exception handled in section 6.1 (`aria-disabled`).

The attributes `input-value` and `default-open` that the old element observed never had an effect and are no longer observed (13.6).

### 3.3 Commands and readouts

| Name | Where | Meaning |
| --- | --- | --- |
| `update(options)`, `refresh(argument?)`, `destroy()` | handle | Standard shape. `refresh()` reconciles synchronously. `refresh({ viewRevision })` also acknowledges a view descriptor (3.5); a malformed argument (not an object with an integer `viewRevision`) throws `TypeError`. |
| `focusKey(key, { preventScroll? })` | handle and element | Moves focus to the tab `key` if it exists and is enabled; returns `true` on success. Never changes selection, even with `activation: 'automatic'`. `focusKey(null)` focuses the current tab stop. |
| `value` | readout | The committed selection (a string key) or `null`. |
| `focusedKey` | readout | The tab that holds the roving focus, or `null`. |
| `viewRevision`, `acknowledgedRevision` | readout | The latest published descriptor revision (0 before any) and the latest revision the host acknowledged. |
| `getState()` | handle | Legacy compatibility: `{ value }`. |

```ts
export interface TabsHandle extends Controller<TabsOptions> {            // Controller: update, refresh, destroy
  refresh(argument?: { viewRevision: number }): void;
  focusKey(key: TabKey | null, options?: { preventScroll?: boolean }): boolean;
  getState(): { value: string | null };
  readonly value: string | null;
  readonly focusedKey: string | null;
  readonly viewRevision: number;
  readonly acknowledgedRevision: number;
}
```

A command on a destroyed handle returns `false` and does nothing; a readout keeps its last value (TABS-115). The old element's `show()` and `hide()` proxied to methods the controller never had and are removed (13.6).

### 3.4 Events (exact)

All events bubble, are composed, use only names registered in `UI_EVENTS`, and (except where stated) are dispatched on the root. No new event name is needed. A nested Tabs' events bubble through an outer Tabs element like any DOM event; the outer controller does not listen for them and a host distinguishes them by `event.target`.

```ts
export interface TabsRequest { value: string; reason: TabsReason; originalEvent?: Event }
export interface TabsChange { value: string | null; reason: TabsReason | 'recovery' }

export interface TabsActionDetail {
  key: string;
  reason: 'pointer' | 'touch' | 'pen' | 'keyboard' | 'virtual';
  element: HTMLElement;                 // the tab; the event is dispatched on it
  href: string;                         // the tab's href property value (resolved URL)
  shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean;
  originalEvent: Event;                 // the native click, still dispatching: a host may preventDefault() it
}
export interface TabsViewChange { view: TabsView; revision: number; reason: 'initial' | 'selection' | 'options' | 'collection' | 'presence' }
```

| Event | Cancelable | Detail | Dispatched on |
| --- | --- | --- | --- |
| `ui-value-request` | yes | `TabsRequest` | root |
| `ui-value-change` | no | `TabsChange` | root |
| `ui-action` | no | `TabsActionDetail` | the **tab** (bubbles to the root; one dispatch) |
| `ui-view-change` | no | `TabsViewChange` | root |

**Reasons.** `pointer` (mouse), `touch`, `pen`: a click on the tab. `keyboard`: Enter or Space on the focused tab. `virtual`: a click with no pointer type (assistive technology, `element.click()`). `focus`: automatic activation, meaning the selection follows focus (an arrow, Home, End or typeahead key in automatic mode, and entry focus when nothing is selected, 6.3). This is the shared vocabulary of decision D-046; the old `'activate'` and `'navigate'` reasons are replaced (B-1 in 13.6).

**Ordering and counts.** A user gesture whose result differs from the committed value emits exactly one `ui-value-request`, then (uncontrolled and not cancelled, or controlled and later accepted) exactly one `ui-value-change`. A gesture whose result equals the committed value emits no request. A link activation emits `ui-value-request` first (when eligible, 6.6), `ui-action` after. `update()`, `refresh()`, option changes and reconnect never emit a request or a change. A recovery commit (5.2) emits a `ui-value-change` with reason `'recovery'` and never a request. `ui-view-change` follows `ui-value-change` for the same commit.

### 3.5 The view descriptor (`panelMount: 'selected'`)

```ts
export interface TabsView {
  /** The effective selected key (present among the tabs), or null. */
  selectedKey: string | null;
  /** One entry per tab key, in collection order. */
  panels: ReadonlyArray<{
    key: string;
    /** The host must keep (or create) this panel's element in the DOM. */
    mount: boolean;
    /** selected: the selected tab's panel. exiting: it was selected a moment ago and its exit presence is still running. inactive: otherwise. */
    phase: 'selected' | 'exiting' | 'inactive';
  }>;
}
```

`mount` is `true` when `phase` is `selected` or `exiting`, or when the key is in `forceMountKeys`; otherwise `false`. The revision is a positive integer that increases by one for every published descriptor within one attachment (it restarts at 1 after a reconnect). A descriptor is published only when it differs from the last published one (deep comparison of `selectedKey` and `panels`). Publication happens after the commit that changed it (3.4 ordering) and once after the first scan that found the collection (`reason: 'initial'`). With `panelMount: 'retained'` nothing is published and `viewRevision` stays 0. Reasons: `selection` (value changed), `options` (`forceMountKeys`, `disabledKeys` or `panelMount` changed), `collection` (tabs added or removed), `presence` (an exit finished).

Acknowledgement: `refresh({ viewRevision: r })` reconciles the DOM exactly as `refresh()` does, and additionally records `r` as acknowledged when `r` equals the current revision and is greater than the last acknowledged one. An obsolete acknowledgement (`r` below the current revision) or an unknown future one is ignored for acknowledgement purposes (disposition `ignored: obsolete view revision`) but still reconciles. Acknowledgement has no other effect; Tabs never waits for it (ISSUE T-04).

## 4. API mapping (source member to Keel)

Classifications: `behaviour`, `native-platform`, `host-rendering`, `framework-integration`, `appearance`, `compatibility`, `internal-extension`. Dispositions: implement, native equivalent, integration deferred, appearance deferred, compatibility difference, not applicable. Requirement IDs refer to section 11. Every record of the slice has a row; inherited DOM members are in enumerated groups (4.6).

### 4.1 `Tabs`, `TabsProps`, `TabsRenderProps`, `AriaTabListProps` (root)

| Source member | Source behaviour and default | Classification | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `Tabs` | Root; builds the collection from children, creates tab list state, renders a `div` with `data-orientation`, `data-focused`, `data-focus-visible`, `data-disabled` | behaviour | the `ui-tabs` element and `attachTabs(root, options)` | one attachment per root; section 8 | TABS-001 to 015, 101 | implement |
| `TabsProps.selectedKey`, `TabListProps.selectedKey` (stately) | Controlled selection key | behaviour | option `value` (`TabKey \| null`) | controlled when defined at first attach; section 5 | TABS-004, 002 | implement |
| `defaultSelectedKey` | Uncontrolled initial key; else the first non-disabled tab, else the first tab | behaviour | option `defaultValue`; fallback rule 5.2 | applied once per attachment | TABS-004 | implement; all-disabled rule SD-11 |
| `onSelectionChange(key)` | Called with the key when selection changes (not called when the key is null) | behaviour | `ui-value-request` (cancelable request) then `ui-value-change` (notification); callbacks `onValueChange`, `onValueCommit` | request on gesture, change on acceptance | TABS-001, 002, 112 | implement; request/acceptance protocol instead of a callback (D-044 pattern) |
| `keyboardActivation` (`'automatic'` default) | `selectOnFocus` for the collection | behaviour | option `activation` (`'manual'` default) | both modes implemented | TABS-001, 002 | implement; default differs (D-019, SD-2) |
| `orientation` (`'horizontal'`) | Keyboard delegate and `aria-orientation` | behaviour | option `orientation` | projected on list and root (section 9) | TABS-003 | implement |
| `shouldFocusWrap` (`true`) | Wrap at the ends | behaviour | option `shouldFocusWrap` | | TABS-003 | implement |
| `isDisabled` | Whole list disabled, selection still shown | behaviour | option `disabled` | | TABS-105 | implement |
| `disabledKeys` | Keys that cannot be selected, focused or interacted with | behaviour | option `disabledKeys` | | TABS-003, 105 | implement |
| `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` (root and list) | DOM props; labels go to the tablist | native-platform | host-authored on the `list` part (labelling) or the root (`id`, description) | host-owned, never written | TABS-102 | native equivalent |
| `items`, `children`, `dependencies`, `idScope`, `addIdAndValue` (`CollectionProps`, `Collection`) | Collection construction from React children or data | framework-integration | none: the collection is the host's DOM (`tab` and `panel` parts) | `refresh()` rescans | TABS-107 | not applicable (SD-10) |
| `className`, `style`, `render`, `slot`, `children` (function form), `RenderProps`, `StyleRenderProps`, `DOMRenderProps`, `ClassNameOrFunction`, `StyleOrFunction`, `ChildrenOrFunction`, `DOMRenderFunction`, `PossibleLinkDOMRenderProps`, `SlotProps` | Render-prop and styling plumbing | framework-integration / appearance | none: host markup and CSS | | none | not applicable (SD-10) |
| `TabsRenderProps.orientation` (`data-orientation`) | Root orientation selector | appearance | root `data-ui-orientation` and the legacy `data-orientation` (compat alias) | derived from options | TABS-102 | implement |
| `data-focused`, `data-focus-visible` (root) | Focus-within and focus-visible on root | native-platform | `:focus-within`, `:has(:focus-visible)` | none | none | native equivalent |
| `data-disabled` (root) | Whole list disabled | behaviour | root `data-ui-state` token `disabled` | derived | TABS-105 | implement |
| `TabsContext` | Context to share props with children | framework-integration | none | | none | not applicable (SD-10) |
| `TabListStateContext`, `TabListState`, `SingleSelectListState`, `ListState` (`collection`, `disabledKeys`, `selectionManager`, `selectedKey`, `setSelectedKey`, `selectedItem`, `isDisabled`) | Tab list state shared with parts | framework-integration | readouts `value`, `focusedKey`, `viewRevision`; option `disabledKeys`; no state object | the controller's context | TABS-115 | not applicable as an API; behaviour implemented (SD-10) |

### 4.2 `TabList`, `TabListProps`, `TabListRenderProps`

| Source member | Source behaviour and default | Classification | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `TabList` | `role="tablist"`, `aria-orientation`, labels, keyboard handling | behaviour | part `list` | controller writes `role`, `aria-orientation`; delegated listeners | TABS-001 to 003, 102 | implement |
| `TabListProps.aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | Accessible name and description of the tablist | native-platform | host attributes on `list` | host-owned | TABS-102 | native equivalent |
| `TabListProps.className`, `style`, `render`, `children`, `items`, `dependencies`, `idScope`, `addIdAndValue` (Omit `disabledKeys`) | Rendering and collection construction | framework-integration | none | | none | not applicable (SD-10) |
| `TabListRenderProps.orientation` (`data-orientation`), `.state` | List orientation selector, state object | appearance / framework-integration | list `data-ui-orientation` and `aria-orientation` | derived | TABS-102 | implement; state object not applicable |

### 4.3 `Tab`, `TabProps`, `TabRenderProps`, `AriaTabProps` behaviour

| Source member | Source behaviour and default | Classification | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `Tab` | `role="tab"`, `aria-selected`, `aria-controls` (selected only), `aria-disabled`, roving `tabIndex` | behaviour | part `tab` (`<button>` or `<a href>`) | controller writes all of these | TABS-102, 105, 106 | implement; `aria-controls` on every tab (SD-3) |
| `TabProps.id` (`Key`) | The tab's key | behaviour | `data-ui-key` (alias `data-ui-value`); the DOM `id` is separate | host-owned key; `id` generated if missing | TABS-005, 101 | implement |
| `TabProps.isDisabled` | Disabled tab | behaviour | native `disabled`, `aria-disabled="true"`, `data-ui-disabled` or option `disabledKeys` (6.1) | | TABS-105 | implement |
| `href`, `hrefLang`, `target`, `rel`, `download`, `ping`, `referrerPolicy` (`LinkDOMProps`) | Link tab: an `<a>` with the link attributes | native-platform | native `<a href>` attributes, host-authored | host-owned; never written | TABS-008 | native equivalent |
| `routerOptions` | Router integration | framework-integration | none: the host routes in a `ui-action` listener | | TABS-008 | not applicable |
| link activation (`linkBehavior: 'selection'`, `shouldSelectOnPressUp` for links) | Opens the link through the router and resets the selection to what it was | behaviour | `ui-action` plus (eligible) `ui-value-request`; native navigation untouched | section 6.6 | TABS-008 | implement; difference SD-6 |
| `onPress`, `onPressStart`, `onPressEnd`, `onPressChange`, `onPressUp`, `onClick` (`PressEvents`, `PressEvent`: `type`, `pointerType`, `target`, `shiftKey`, `ctrlKey`, `metaKey`, `altKey`, `x`, `y`, `key`, `continuePropagation`) | Press phases and selection on press start | native-platform | native pointer, key and `click` events on the tab. The press service's phases are internal; host-visible results are `ui-value-request` and `ui-action`. `pointerType` appears as `reason`; modifiers on `ui-action` | | TABS-103 | native equivalent (SD-1); no `continuePropagation` (D-022) |
| `onHoverStart`, `onHoverEnd`, `onHoverChange` (`HoverEvents`, `HoverEvent`: `type`, `pointerType`, `target`) | Hover callbacks | native-platform | `:hover`, native `pointerenter`/`pointerleave` | host | none | native equivalent |
| `onFocus`, `onBlur`, `onFocusChange` (`FocusEvents`) | Focus callbacks | native-platform | native `focus`/`blur`, `focusin`/`focusout` | host | TABS-106 | native equivalent |
| `TabRenderProps.isSelected` (`data-selected`) | Selected | behaviour | tab `aria-selected`, `data-ui-state` token `selected`, legacy `data-active` | derived from the committed value | TABS-102 | implement |
| `isDisabled` (`data-disabled`) | Disabled | behaviour | `aria-disabled`, token `disabled` | derived | TABS-105 | implement |
| `isPressed` (`data-pressed`) | Pressed | behaviour | token `pressed` | the press service's phase | TABS-103 | implement |
| `isHovered` (`data-hovered`) | Hovered | native-platform | `:hover` | | none | native equivalent |
| `isFocused`, `isFocusVisible` (`data-focused`, `data-focus-visible`) | Focus | native-platform | `:focus`, `:focus-visible` | | none | native equivalent |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` (`AriaLabelingProps`) | Tab labelling | native-platform | host attributes, never written | host-owned | TABS-102 | native equivalent |
| `AriaTabProps.shouldSelectOnPressUp` | Select on press up | behaviour | none: selection happens on the native click (press up) always | | TABS-103 | compatibility difference (SD-1) |
| `className`, `style`, `render`, `children`, `PossibleLinkDOMRenderProps` | Rendering | framework-integration | none | | none | not applicable (SD-10) |
| typeahead (in `useSelectableCollection`, not a `TabsProps` member) | Typing a character moves focus to the next tab whose text starts with it | behaviour | built in; text from `data-ui-text` or content | | TABS-104 | implement |

### 4.4 `TabPanels`, `TabPanelsProps`

| Source member | Source behaviour and default | Classification | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `TabPanels` | Groups panels; writes `--tab-panel-width` and `--tab-panel-height` and animates them when the selected panel changes size and the element has a size transition | appearance | part `panels` (optional, host-owned, ignored by the controller) | nothing written | none | grouping native equivalent; size variables excluded (SD-9) |
| `TabPanelsProps.className`, `style`, `render`, `children`, `items`, `dependencies`, `idScope`, `addIdAndValue` | Rendering and collection | framework-integration / appearance | none | | none | not applicable (SD-10) |
| `TabPanelsProps.aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | Labelling of the group | native-platform | host attributes on `panels` | host-owned | none | native equivalent |

### 4.5 `TabPanel`, `TabPanelProps`, `TabPanelRenderProps`, `AriaTabPanelProps`

| Source member | Source behaviour and default | Classification | Keel surface and type | Ownership, update, reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `TabPanel` | `role="tabpanel"`, `aria-labelledby` of the selected tab, `tabIndex 0` when there is no tabbable child, `inert` when not selected | behaviour | part `panel` | controller writes `role`, `aria-labelledby`, `tabindex`, `hidden`, `inert` | TABS-006, 102 | implement |
| `TabPanelProps.id` (`Key`) | The key of the tab it belongs to | behaviour | `data-ui-key` (alias `data-ui-value`) | host-owned | TABS-005, 101 | implement |
| `shouldForceMount` (`false`) | Keep an inactive panel mounted (inert) instead of unmounting it | behaviour | option `forceMountKeys` (with `panelMount: 'selected'`); in `retained` mode every panel is mounted | | TABS-011, 109 | implement; difference SD-4, SD-5 |
| unmount of inactive panels (default) | `TabPanel` returns `null` unless selected, force-mounted or exiting | host-rendering | `panelMount: 'selected'` plus `ui-view-change` and `refresh({viewRevision})` (2.2, 3.5) | host renders | TABS-011, 109 | implement as a host-renderer boundary (SD-4) |
| `isInert` (`data-inert`) | Inactive force-mounted panel is non-interactive | behaviour | `inert` attribute (and `hidden` when not exiting) | controller-owned | TABS-006 | implement |
| `isEntering` (`data-entering`), `isExiting` (`data-exiting`) | Presence phases for animation; not applied to the initially selected panel | behaviour | `data-ui-transition="entering"` or `"exiting"` | controller-owned (machine P) | TABS-009, 108 | implement |
| `isFocused`, `isFocusVisible` (`data-focused`, `data-focus-visible`) | Focus | native-platform | `:focus`, `:focus-visible` | | none | native equivalent |
| `state` (render props) | Tab list state | framework-integration | none | | none | not applicable |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` (`AriaLabelingProps`) | Panel labelling; `aria-labelledby` defaults to the tab | native-platform | host attributes win; the controller writes `aria-labelledby` only when the host did not author one (7.1) | | TABS-102 | native equivalent plus default |
| `className`, `style`, `render`, `children`, `RenderProps` | Rendering | framework-integration | none | | none | not applicable (SD-10) |

### 4.6 Inherited global DOM members (enumerated groups)

`GlobalDOMAttributes<HTMLDivElement>` and `FocusableElement` add native attributes and handlers to every part. Tabs renders no element of its own, so all of them are native: the host puts them on its own elements.

| Group | Members (exactly) | Classification | Keel | Disposition |
| --- | --- | --- | --- | --- |
| Identity and language | `id`, `dir`, `lang`, `translate`, `hidden`, `inert`, `suppressHydrationWarning` | native-platform / framework-integration | host attributes. `dir` and the computed direction decide RTL (6.3). `hidden` and `inert` on panels are controller-owned after attach (7.1, host `inert` is preserved). `suppressHydrationWarning` is React-only | native equivalent; `suppressHydrationWarning` not applicable |
| Labelling | `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | native-platform | host attributes (4.1 to 4.5) | native equivalent |
| Link | `href`, `hrefLang`, `target`, `rel`, `download`, `ping`, `referrerPolicy`, `routerOptions` | native-platform / framework-integration | native `<a>` attributes; `routerOptions` not applicable | native equivalent |
| Mouse | `onClick`, `onClickCapture`, `onAuxClick`, `onAuxClickCapture`, `onContextMenu`, `onContextMenuCapture`, `onDoubleClick`, `onDoubleClickCapture`, `onMouseDown`, `onMouseDownCapture`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseMoveCapture`, `onMouseOut`, `onMouseOutCapture`, `onMouseOver`, `onMouseOverCapture`, `onMouseUp`, `onMouseUpCapture` | native-platform | native events on the host's elements. The controller adds `click` handling (via the press service) on tabs and a `mousedown` default-prevent on disabled tabs only (6.1) | native equivalent |
| Touch | `onTouchCancel`, `onTouchCancelCapture`, `onTouchEnd`, `onTouchEndCapture`, `onTouchMove`, `onTouchMoveCapture`, `onTouchStart`, `onTouchStartCapture` | native-platform | native events; no touch handling beyond the press service's | native equivalent |
| Pointer | `onPointerDown`, `onPointerDownCapture`, `onPointerMove`, `onPointerMoveCapture`, `onPointerUp`, `onPointerUpCapture`, `onPointerCancel`, `onPointerCancelCapture`, `onPointerEnter`, `onPointerLeave`, `onPointerOver`, `onPointerOverCapture`, `onPointerOut`, `onPointerOutCapture`, `onGotPointerCapture`, `onGotPointerCaptureCapture`, `onLostPointerCapture`, `onLostPointerCaptureCapture` | native-platform | native events; the press service listens to `pointerdown`, `pointerup`, `pointermove`, `pointercancel` and releases them with the attachment | native equivalent |
| Scroll and wheel | `onScroll`, `onScrollCapture`, `onWheel`, `onWheelCapture` | native-platform | native events; no handling | native equivalent |
| Animation and transition | `onAnimationStart`, `onAnimationStartCapture`, `onAnimationEnd`, `onAnimationEndCapture`, `onAnimationIteration`, `onAnimationIterationCapture`, `onTransitionCancel`, `onTransitionCancelCapture`, `onTransitionEnd`, `onTransitionEndCapture`, `onTransitionRun`, `onTransitionRunCapture`, `onTransitionStart`, `onTransitionStartCapture` | native-platform | native events. Presence reads the browser's animation list, not these events (6.8) | native equivalent |
| `FocusableElement` (DOM element type) | the element interface (191 members) | native-platform | the host element | native equivalent |
| Type-only aliases | `Key`, `Orientation`, `ContextValue`, `Collection` | framework-integration | `TabKey = string \| number`; `Orientation` is the option union; the collection is the DOM scan (K08) | not applicable as API |
| `Collection` (stately interface) | `size`, `getKeys`, `getItem`, `at`, `getKeyBefore`, `getKeyAfter`, `getFirstKey`, `getLastKey`, `getChildren`, `getTextValue`, `filter`, `[Symbol.iterator]` | framework-integration | none: document order of the owned `tab` parts is the collection; navigation uses `moveIndex` over it and `textLabel` for text | not applicable as API; behaviour implemented |
| `Node` (stately interface) | `type`, `key`, `value`, `level`, `hasChildNodes`, `childNodes`, `rendered`, `textValue`, `aria-label`, `index`, `wrapper`, `parentKey`, `prevKey`, `nextKey`, `firstChildKey`, `lastChildKey`, `props`, `shouldInvalidate`, `render` | framework-integration | `key` is `data-ui-key`; `textValue` is the typeahead label (`data-ui-text` or text); `aria-label` is a host attribute; `index` is document position; the hierarchy members (`level`, `hasChildNodes`, `childNodes`, `parentKey`, `firstChildKey`, `lastChildKey`) do not exist (tabs are flat); `prevKey`, `nextKey` are document neighbours; `value`, `rendered`, `wrapper`, `props`, `shouldInvalidate`, `render` are React rendering | not applicable as API |

**`FocusableElement` (191 members, exactly).** It is the DOM element interface that the source types its refs with. Tabs renders no element of its own, so every member is the host element's own native member and Tabs adds no counterpart. The members are:

Node constants: `ELEMENT_NODE`, `ATTRIBUTE_NODE`, `TEXT_NODE`, `CDATA_SECTION_NODE`, `ENTITY_REFERENCE_NODE`, `ENTITY_NODE`, `PROCESSING_INSTRUCTION_NODE`, `COMMENT_NODE`, `DOCUMENT_NODE`, `DOCUMENT_TYPE_NODE`, `DOCUMENT_FRAGMENT_NODE`, `NOTATION_NODE`, `DOCUMENT_POSITION_DISCONNECTED`, `DOCUMENT_POSITION_PRECEDING`, `DOCUMENT_POSITION_FOLLOWING`, `DOCUMENT_POSITION_CONTAINS`, `DOCUMENT_POSITION_CONTAINED_BY`, `DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC`

ARIA reflection properties: `ariaActiveDescendantElement`, `ariaAtomic`, `ariaAutoComplete`, `ariaBrailleLabel`, `ariaBrailleRoleDescription`, `ariaBusy`, `ariaChecked`, `ariaColCount`, `ariaColIndex`, `ariaColIndexText`, `ariaColSpan`, `ariaControlsElements`, `ariaCurrent`, `ariaDescribedByElements`, `ariaDescription`, `ariaDetailsElements`, `ariaDisabled`, `ariaErrorMessageElements`, `ariaExpanded`, `ariaFlowToElements`, `ariaHasPopup`, `ariaHidden`, `ariaInvalid`, `ariaKeyShortcuts`, `ariaLabel`, `ariaLabelledByElements`, `ariaLevel`, `ariaLive`, `ariaModal`, `ariaMultiLine`, `ariaMultiSelectable`, `ariaOrientation`, `ariaOwnsElements`, `ariaPlaceholder`, `ariaPosInSet`, `ariaPressed`, `ariaReadOnly`, `ariaRelevant`, `ariaRequired`, `ariaRoleDescription`, `ariaRowCount`, `ariaRowIndex`, `ariaRowIndexText`, `ariaRowSpan`, `ariaSelected`, `ariaSetSize`, `ariaSort`, `ariaValueMax`, `ariaValueMin`, `ariaValueNow`, `ariaValueText`

Other `Node`, `Element` and `HTMLElement`/`SVGElement` members: `attributes`, `classList`, `className`, `clientHeight`, `clientLeft`, `clientTop`, `clientWidth`, `currentCSSZoom`, `id`, `innerHTML`, `localName`, `namespaceURI`, `onfullscreenchange`, `onfullscreenerror`, `outerHTML`, `ownerDocument`, `part`, `prefix`, `scrollHeight`, `scrollLeft`, `scrollTop`, `scrollWidth`, `shadowRoot`, `slot`, `tagName`, `attachShadow`, `checkVisibility`, `closest`, `computedStyleMap`, `getAttribute`, `getAttributeNS`, `getAttributeNames`, `getAttributeNode`, `getAttributeNodeNS`, `getBoundingClientRect`, `getClientRects`, `getElementsByClassName`, `getElementsByTagName`, `getElementsByTagNameNS`, `getHTML`, `hasAttribute`, `hasAttributeNS`, `hasAttributes`, `hasPointerCapture`, `insertAdjacentElement`, `insertAdjacentHTML`, `insertAdjacentText`, `matches`, `releasePointerCapture`, `removeAttribute`, `removeAttributeNS`, `removeAttributeNode`, `requestFullscreen`, `requestPointerLock`, `scroll`, `scrollBy`, `scrollIntoView`, `scrollTo`, `setAttribute`, `setAttributeNS`, `setAttributeNode`, `setAttributeNodeNS`, `setHTMLUnsafe`, `setPointerCapture`, `toggleAttribute`, `webkitMatchesSelector`, `textContent`, `addEventListener`, `removeEventListener`, `baseURI`, `childNodes`, `firstChild`, `isConnected`, `lastChild`, `nextSibling`, `nodeName`, `nodeType`, `nodeValue`, `parentElement`, `parentNode`, `previousSibling`, `appendChild`, `cloneNode`, `compareDocumentPosition`, `contains`, `getRootNode`, `hasChildNodes`, `insertBefore`, `isDefaultNamespace`, `isEqualNode`, `isSameNode`, `lookupNamespaceURI`, `lookupPrefix`, `normalize`, `removeChild`, `replaceChild`, `dispatchEvent`, `role`, `animate`, `getAnimations`, `after`, `before`, `remove`, `replaceWith`, `nextElementSibling`, `previousElementSibling`, `childElementCount`, `children`, `firstElementChild`, `lastElementChild`, `append`, `prepend`, `querySelector`, `querySelectorAll`, `replaceChildren`, `assignedSlot`, `autofocus`, `dataset`, `nonce`, `tabIndex`, `blur`, `focus`

`ClassNameOrFunction` lists `toString`, `valueOf` and `length` because it includes `string`; those are string members, not API.

The remaining slice records are vocabulary for the above and have no counterpart: `react-aria/Collection`, `react-aria/CollectionProps`, `react-aria/HoverEvent(s)`, `react-aria/PressEvent(s)`, `react-aria/FocusEvents`, and the `react-stately/*` duplicates of the records already mapped.

## 5. Value channels and the form contract

### 5.1 Channels

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Selection (the committed key) | `value` (not `undefined`) at first attachment, fixed for the attachment | `defaultValue`, applied once per attachment (including after reconnect, through `preserve`), then the fallback of 5.2 | `ui-value-request` (cancelable) | Controlled: the host assigns `.options`, calls `update()` or changes the `value` attribute; that is the only acceptance and there is no timeout. Uncontrolled: not cancelling the request commits it. `ui-value-change` follows an accepted request or a recovery | A new attachment re-applies the default. No form reset participates | none (5.4) |
| Focus (the roving tab stop) | none | none | none | Controller-owned: moved by user input, commands and recovery (6.5). Never a host value | A new attachment starts at the selected tab | none |
| Press (a tab is being pressed) | none | none | none | Controller-owned, from the press service | Ends with the press | none |
| View descriptor and acknowledgement | `refresh({viewRevision})` from the host | revision 0, acknowledged 0 | none (`ui-view-change` is a notification) | Host acknowledges; Tabs never waits | New attachment restarts at 0 | none |
| Panel presence (entering, exiting) | none | none | none | Controller-owned, from the browser's animation list (6.8) | New attachment | none |
| Indicator geometry | none | none | none | Controller-owned measurement (6.10) | New attachment | none |

Selection and focus are independent. A refused or pending request never blocks focus movement, and focus movement changes selection only in automatic mode and only through a request (6.3). Manual mode never selects on focus.

### 5.2 Which tab is selected (pure resolution)

The tabs are the owned `tab` parts in document order. A tab is **eligible** when it is not disabled (6.1). Two pure functions decide everything about the value:

- `fallback(tabs)`: the first eligible tab's key; if every tab is disabled, the first tab's key; if there are no tabs, `null`. (Source `findDefaultSelectedKey`, which also prefers the first key over the last when all are disabled; SD-11.)
- `effective(mode, committed, tabs)`: **controlled**: `committed` if a tab with that key exists, else `null`. **Uncontrolled**: `committed` if a tab with that key exists; otherwise, when there is at least one tab, `fallback(tabs)`; when there are no tabs, `null` while `committed` is kept for the tabs that arrive later.

A disabled tab can be the selected tab (the source: "shows that a selection exists, but is not available"): it keeps `aria-selected="true"`, its panel is shown and it is not focusable. This replaces the old controller, which showed nothing when the value was disabled (B-2).

| Situation | Controlled | Uncontrolled |
| --- | --- | --- |
| Attach, `value`/`defaultValue` names an existing tab | that tab | that tab |
| Attach, names no tab, or is `null`/absent | no tab selected, no panel shown, no `aria-selected="true"` | `fallback` |
| Attach, every tab disabled | the named tab if it exists, else none | the first tab (disabled but selected) |
| Attach, zero tabs | none | none; `committed` is kept, so tabs added later with that key are selected |
| Selected tab removed | none (the host owns the value) | `fallback` of the remaining tabs; a recovery commit (below) |
| Selected tab becomes disabled | unchanged | unchanged (it stays selected) |
| Tabs added while none selected | unchanged | the first resolution after the collection became non-empty: `committed` if present, else `fallback` |
| `disabledKeys` or `disabled` change | unchanged | unchanged |

**Recovery commit.** In uncontrolled mode, when the effective value changes without a request (the selected tab was removed, or tabs reappeared after the collection was empty), the controller commits the new effective value, runs the projections, and emits one `ui-value-change` with `reason: 'recovery'`. It never emits `ui-value-request`. The first resolution of an attachment that finds at least one tab is initialisation, not recovery, and emits nothing (a late-arriving collection does not announce itself). ISSUE T-03 asks whether recovery should emit; the fallback if declined is silence (the `value` readout still changes).

### 5.3 Request, commit and change (K07)

1. A gesture produces a target key. If it equals the effective value, nothing happens (no request). If the target tab is absent or disabled the gesture is ignored (6.1).
2. Otherwise the controller sends one `ui-value-request` `{value: key, reason, originalEvent}`. **Controlled:** the committed value does not change; the request is remembered as `pending` with its serial and reason. **Uncontrolled:** if the request is not cancelled the target is committed, projections are written, and `ui-value-change` is emitted once.
3. Controlled acceptance: an `update()` whose `value` equals `pending.value` commits it and emits `ui-value-change` once with the pending reason. An `update()` with any other `value` commits that value silently (a host decision, not a gesture) and clears `pending`. An `update()` with an unchanged `value` leaves `pending` in place; it neither accepts nor cancels. A second gesture replaces `pending` (one outstanding request; the earlier one is obsolete). Refusal is not an event: the host simply never assigns.
4. A host that assigns synchronously inside the `ui-value-request` listener is accepted before the original dispatch returns: the queued `update` is processed, then the stale request settlement is recognised by its serial and ignored. The commit happens once and one `ui-value-change` is emitted.
5. In uncontrolled mode an `update()` never changes the committed value (`defaultValue` is ignored) and `value` is rejected (control mode cannot change).
6. `ui-value-change` is emitted only for a change that began as a request in this attachment, or for a recovery commit. An independent host change, `update()`, a reconnect and a first attach emit nothing.
7. Request detail `value` is always a string key. The `value` option may be a number; `String(n)` is compared.

### 5.4 Form contract

Tabs is not a form control. It writes no `name`, no hidden input, no `ElementInternals` value and takes no part in `FormData`, validity, reset or disabled-fieldset behaviour. A form that contains a Tabs submits exactly what it submitted without it: the controls inside retained panels (hidden and inert) are still ordinary form controls, so their values are submitted, they take part in reset, and a `required` empty control inside a hidden panel still blocks submission with the browser's "not focusable" message. Hosts that need to guard that case reveal the panel (select its tab) in an `invalid` handler; Tabs does not. Controls inside an unmounted lazy panel do not exist and submit nothing (TABS-109, TABS-113).

## 6. Interaction contract

### 6.1 Item policy: disabled tabs (pure, derived on every use)

A tab is **host-disabled** when any of these hold: native `disabled` (not on a gated tab, see below), `aria-disabled="true"` that the controller did not write (7.2), or the presence of `data-ui-disabled`. A tab is **disabled** when it is host-disabled, its key is in `disabledKeys`, or the `disabled` option is true. For a legacy **gated** tab (`data-ui-gated` present), the host signal is `data-ui-disabled === "true"` and the controller owns the native `disabled` property (it writes `disabled` to match, as the old controller did); a gated tab's native `disabled` is never read as a host signal.

A disabled tab: cannot be pressed to select (the press service suppresses the click and any link navigation); cannot receive focus by the pointer (`mousedown` default is prevented); is skipped by arrow, Home, End and typeahead navigation; is never the roving tab stop; carries `aria-disabled="true"` and the token `disabled`. It can still be the selected tab (5.2). A native `button[disabled]` is additionally unfocusable and silent natively; Tabs does not remove the host's `disabled`.

The controller writes `aria-disabled="true"` on tabs that are disabled by option or by the group but not host-disabled. It removes its own write when the cause ends, but only if the current value still equals what it wrote (the conditional-restore rule). 7.2 describes how the controller tells its own `aria-disabled` from the host's.

### 6.2 Pointer, touch and press

Each tab has one `attachPress` handle (shared press service, K02) owned by a per-tab child scope, created when the tab appears and destroyed when it is removed or the attachment ends. The native `click` stays the single activation authority (decision D-006); the service supplies the input kind (`mouse`, `pen`, `touch`, `keyboard`, `virtual`), suppresses activation while the tab is disabled, and suppresses repeated Enter.

| Input | Result |
| --- | --- |
| Primary-button press then release over the tab, enabled | `pressed` token on the tab from press start to end. One activation at the native click: target key = the tab. Selection happens on click (press up), not on press down (SD-1) |
| Press then drag off the tab and release | `pressed` token removed when the pointer leaves, no click, no request |
| Pointer cancel (for example a touch scroll) | token removed, no request |
| Secondary or middle button | ignored (the press service only tracks the primary button); a link tab's native middle-click behaviour is untouched |
| Click on the selected tab | no request (6.3 rule: target equals the effective value) |
| Click on a disabled tab | suppressed (default prevented, immediate propagation stopped by the press service); no request, no action; `mousedown` default is prevented so focus does not move |
| Native click with no pointer type (assistive technology, `element.click()`) | activation with reason `virtual` |
| Touch tap | reason `touch`; pen: `pen`; mouse: `pointer` |
| Enter on a focused tab | the native button click (or the link's native activation) happens on keydown (decision D-006); reason `keyboard`; a held Enter repeats the keydown but activates once |
| Space on a focused `<button>` tab | the native click at keyup; reason `keyboard` |

Pointer focus follows the browser: a press focuses the tab (every tab has a `tabindex`, which also makes WebKit focus it, decision D-043). The focus event updates the roving tab stop (6.5) and, in automatic mode, never requests selection on its own (the click that follows is the one gesture; TABS-002 asserts there is exactly one request).

### 6.3 Keyboard

All key handling is delegated on `list`, applies only when the event target is a `tab` of this instance, is ignored while `isComposing` or `keyCode 229`, and ignores any key combined with Ctrl, Meta or Alt (Shift is accepted and behaves like the plain key; the source's Ctrl+Home and Ctrl+End are not special, SD-7).

| Key | Horizontal | Vertical | Effect |
| --- | --- | --- | --- |
| Right arrow | next tab in LTR, previous in RTL | next in LTR, previous in RTL | focus moves; the key's default is prevented |
| Left arrow | previous in LTR, next in RTL | previous in LTR, next in RTL | as above |
| Down arrow | not handled | next | as above |
| Up arrow | not handled | previous | as above |
| Home, End | first and last eligible tab | same | as above |
| Page Up, Page Down | not handled | not handled | default untouched |
| Enter, Space | native activation (6.2), link Space (6.6) | same | |
| a printable character | typeahead (6.4) | same | |
| Tab, Shift+Tab, Escape | native | native | not handled |

A vertical tab list therefore answers to all four arrows, as the source's `TabsKeyboardDelegate` does (it maps left and right onto above and below, reversed in RTL); horizontal lists ignore Up and Down (SD-7). "Next" and "previous" are the next and previous **eligible** tab in document order from the tab that holds the event's focus; with `shouldFocusWrap` (default true) a move past either end wraps, without it the move finds no target and the key is not prevented. A single eligible tab wraps to itself: no focus change. Direction is read from the resolved `direction` of `list` at the moment of the key (`directionOf`), so a host changing `dir` is honoured.

**What navigation does.** The target tab is focused (it becomes the roving tab stop). In **manual** mode that is all: selection and panels do not change. In **automatic** mode, if the target's key differs from the effective value, the controller sends one `ui-value-request` with reason `focus`; if it equals the effective value, nothing more happens. The request follows the controlled protocol of 5.3: a refused request leaves the selected tab and its panel as they were while focus stays on the target. Automatic mode also requests selection when focus **enters** the list while nothing is selected (a controlled value matching no tab, or `null`) and the entry tab (6.5) is eligible: one request with reason `focus` for that tab. Programmatic `focus()` of an unselected tab and focus returning to the list do not request (SD-12). Manual mode never requests on entry.

### 6.4 Typeahead

Typing a single printable character (unmodified, outside composition) while a tab has focus moves focus to the first eligible tab, searching forward from the focused tab and wrapping, whose label starts with the typed buffer (`createTypeahead(scope, 1000, { locale: () => localeOf(root) })`: a case- and accent-insensitive `Intl.Collator`, source parity, decision D-045). A repeated single character cycles through matches. Labels are `data-ui-text` or the normalised text content. While the buffer is active a Space joins the search instead of activating the tab (its keydown and keyup defaults are prevented). A match behaves exactly like navigation (6.3): focus moves and, in automatic mode, one request with reason `focus` follows when the key differs from the effective value. No match clears the buffer and does nothing.

### 6.5 Focus model (roving tab stop)

Exactly one tab is the sequential entry point of the list: the **tab stop**. It is, in order of preference, the focused key if that tab is eligible, else the effective selected key if eligible, else the first eligible tab, else none (all tabs disabled, or no tabs). The tab stop gets `tabindex="0"`; every other tab gets `tabindex="-1"`. A tab that is a disabled `<button>` is still written `tabindex="-1"` (harmless). The `list` itself is not focusable and gets no `tabindex`.

| Event | Effect on the focused key |
| --- | --- |
| `focusin` on an eligible tab | the focused key becomes that tab; the list is `focused` |
| `focusin` on a disabled tab (programmatic focus) | ignored: the focused key is unchanged. A key press there still navigates, starting from that tab's position |
| `focusout` leaving the list | the list is `idle`; the focused key is kept as the tab stop |
| the effective value changes while the list is `idle` | the focused key becomes the new effective value (source `useTabListState`), so Tab from outside enters at the selected tab |
| the effective value changes while the list is `focused` | the focused key is unchanged |
| the focused tab is removed, hidden or becomes disabled | the focused key becomes the next surviving eligible tab, else the previous, else none. If DOM focus was inside the list or had just been lost to `body` with the removed tab (the `lostFocus` rule), DOM focus is moved to the new tab stop; if focus was elsewhere it is not touched |
| `focusKey(key)` | focuses an eligible present tab; selection untouched |

DOM focus is read from the browser (`focusin`, `focusout`, `document.activeElement` inside the scan effect); the machine holds no second focus flag that can disagree. The panel's own sequential focus (6.7) is separate.

### 6.6 Link tabs

A `tab` that is an `<a href>` is a link tab. Native navigation is never replaced: the controller does not call `preventDefault()` on an enabled link's click, does not open links itself and does not rewrite `href`. What it adds is a notification and, for plain same-context activations, a selection request.

A link-tab **activation** is the native click (mouse, Enter, assistive technology), delivered through the press service with its input kind. For an enabled link tab:

1. If the activation is *eligible for selection* (primary button, no Ctrl, Meta, Shift or Alt, the link's `target` is empty, `_self` or absent, and no `download` attribute) and the tab's key differs from the effective value, send one `ui-value-request` (reason from the input kind).
2. Then dispatch one `ui-action` on the tab with `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey, originalEvent}`. `originalEvent` is the click, still dispatching, so a router in the listener may call `originalEvent.preventDefault()` and take over; the controller never does.
3. The click's default action (navigation, new tab, download) then proceeds unless the host prevented it.

Selection and navigation are independent: a refused or cancelled request does not stop navigation, and cancelling navigation does not undo a commit. A modified, `target="_blank"` or `download` activation still emits `ui-action` (so a router can see it) but never a request, because the current page's selection is not what it changes. A disabled link tab is inert: the click is suppressed, so no navigation, request or action.

**Space.** A native `<a>` is not activated by Space, but the tab pattern expects it. On a focused link tab, Space (unmodified, no active typeahead) has its keydown default prevented (no page scroll), and its keyup, if the same tab still has focus, calls `tab.click()` once; that click is an ordinary activation, so it takes part in the rules above (proposal P-3). A held Space activates once.

**Automatic mode and links.** Arrow navigation onto a link tab only requests selection (reason `focus`); it never navigates and emits no `ui-action` (SD-6: the source navigates). Enter on the now-selected tab then activates the link: no second request (the key equals the effective value), one `ui-action`, native navigation. This is how Tabs avoids duplicate selection requests for one user intent.

### 6.7 Panels: visibility, inertness, focus

For every present `panel` with key `k`:

| Condition | Writes |
| --- | --- |
| `k` equals the effective value | `role="tabpanel"`; `hidden` removed; `inert` removed **only if the controller wrote it** (a host-authored `inert` is kept); `aria-labelledby` to the tab's id unless the host authored `aria-label` or `aria-labelledby`; `tabindex="0"` if the panel has no tabbable descendant, else no controller `tabindex` |
| `k` is not the effective value (retained panels) | `role="tabpanel"`; `inert`; `hidden` (after exit presence, 6.8); the controller's `tabindex` is withdrawn (the panel's original `tabindex`, if any, is restored); `aria-labelledby` unchanged |
| the panel has no tab (orphan) | as inactive; never selected |
| no effective value | every panel is inactive |

**Tabbable descendants.** `hasTabbable(panel)` is a pure function over the panel's subtree: an element matching `a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]` that is not `:disabled`, has no `tabindex < 0`, and has no `[hidden]` or `[inert]` ancestor inside the panel. It reads no layout (an element hidden only by CSS counts). It is evaluated on attach, on every refresh (which the base triggers for child-list changes and `disabled`) and when the selection changes. A host that changes a descendant's `tabindex` alone calls `refresh()` (documented limit; the controller does not observe `tabindex`, which it also writes).

**Focus recovery when the selection changes (TABS-007).** When the effective value changes from A to B for any reason (gesture, accepted request, host `update()`, recovery) and `document.activeElement` is inside panel A (contained by it, outside any nested instance's own parts), the controller moves focus to the tab of B if that tab is eligible, else to the list's tab stop (6.5), if there is one. This happens **before** panel A is made inert or hidden, so focus never falls to `body` in between. If focus is anywhere else (on a tab, on the selected panel, outside the component) it is never moved. A panel that the host removes while focus is inside it is outside this rule (the browser drops focus; the controller cannot see it coming).

Hidden and inert panels are excluded from sequential focus and from the accessibility tree (`hidden`), cannot be focused programmatically (`inert`) and cannot be clicked. Their form controls keep their values (5.4).

### 6.8 Presence of panels (K24, `waitForAnimations`)

Keel adds no animation. A host animates with CSS keyed on `data-ui-transition` (`entering`, `exiting`) or with the Web Animations API. The controller waits for the browser's own list of running finite animations on the panel and its subtree, using the shared `waitForAnimations(scope, panel, done)`; infinite animations are ignored (the service's default); there is no timeout option.

Each panel key has one presence owner P (section 8.3) with phases `unmounted`, `hidden`, `entering`, `active`, `exiting`, `stopped`. The rules:

- **Initial.** The panel that is selected when the attachment resolves its first non-empty collection goes straight to `active`: no `entering` (source: the initially selected panel does not animate). Other present panels go to `hidden`.
- **A commit from A to B** (any cause). Panel A, if present and shown: `inert` immediately, `data-ui-transition="exiting"`, **not** hidden yet. Panel B, if present: shown (`hidden` removed), `data-ui-transition="entering"`. The waits start **after** the commit's `ui-value-change` has been delivered, so an animation the host starts in that listener (or that CSS starts from the new attribute) is seen. When A's wait completes (all finite animations finished or cancelled; with none, in the next microtask) and A is still not selected, A becomes `hidden`, `data-ui-transition` is removed, and the controller records that the exit settled (this ends A's `exiting` descriptor phase in lazy mode). When B's wait completes B's transition attribute is removed.
- **Interruption.** A selection that returns to A while A is exiting cancels the exit: A is shown, un-inerted, and enters again (`entering` with a fresh wait). B, now outgoing, follows the commit rule. Completions carry a per-panel generation, so a finished old animation of A cannot hide the re-selected A (TABS-009).
- **Removal.** A panel element removed by the host in any phase goes to `unmounted` and its waits are cancelled. A panel element added (lazy mounting, or a host adding panels at any time) goes to `hidden` or `active` or `entering` according to the rules above.
- **No animations.** With nothing running, the exit and enter complete in the next microtask. The attributes may therefore exist for one microtask; the end state (selected panel shown, others hidden and inert) is reached before any later task.
- **Destroy.** All waits are cancelled with the attachment (their operations are released); the panel attributes are restored (7.1). A late animation finish after destroy changes nothing.

Selection and presence are separate: `aria-selected`, the tab stop, `ui-value-change` and the descriptor never wait for an animation (TABS-009, TABS-010).

### 6.9 Lazy panel mounting (`panelMount: 'selected'`, TABS-011, TABS-109)

The host-renderer boundary. Tabs never creates, clones, moves or removes a panel element. In lazy mode it describes which panels it needs (3.5) and observes the DOM afterwards.

- A tab whose panel is not in the DOM is selectable. It is `aria-selected="true"` and shows no `aria-controls`; the host renders the panel when it receives the descriptor. When the element appears (a refresh, normally the base's batched one) the panel is wired, shown and enters (6.8) because the selection happened after the first resolution.
- The `exiting` panel stays `mount: true` until its exit settles; then a new descriptor (reason `presence`) says `mount: false` for that key, unless the key is in `forceMountKeys`.
- A force-mounted inactive panel is mounted, hidden and inert exactly as a retained panel is, and keeps its local state; a non-force-mounted inactive panel is removed by the host and loses its local state. When it returns it is a new element.
- The host may ignore a descriptor (static markup): panels it leaves mounted are hidden and inert like retained panels; the controller never removes them.
- The host may remove an exiting panel early: the controller observes `unmounted`, cancels that panel's waits and records the exit as settled. The host may render a selected panel late or never: the tab stays selected and Tabs makes no other change.
- A stale acknowledgement (3.5) changes nothing except that it is not recorded. Descriptor emission is idempotent: an update that leaves the descriptor unchanged emits nothing.
- With `panelMount: 'retained'` nothing is emitted, the panels are as the host left them, and unselected panels are hidden and inert. Switching the option by `update()` between the two modes takes effect on the next projection (a switch to `selected` emits `reason: 'options'` when the descriptor differs from none, i.e. immediately; a switch to `retained` publishes nothing and keeps panels as they are).

### 6.10 Selection indicator (PROPOSAL P-2)

The source's `SelectionIndicator` is a presentation lifecycle: it follows the selected tab and never owns or delays selection. Tabs' behavioural share is small and measurable: when an `indicator` part exists, the controller keeps four custom properties on it equal to the selected tab's border box in the list's coordinate space, so a host can position and transition one indicator element with CSS without measuring anything.

| Property | Value |
| --- | --- |
| `--ui-tabs-indicator-left` | `tabRect.left - listRect.left - list.clientLeft + list.scrollLeft`, in px, two decimals |
| `--ui-tabs-indicator-top` | `tabRect.top - listRect.top - list.clientTop + list.scrollTop`, in px |
| `--ui-tabs-indicator-width`, `--ui-tabs-indicator-height` | the tab's rectangle width and height, in px |

They are written through `life.style` on the `indicator` element only (so destroy restores them and a host's own value is kept), measured synchronously after each commit and after each refresh that changed the collection, and re-measured when a `ResizeObserver` (one observer, observing `list` and every tab, rebuilt when the collection changes) reports a size change. When no tab is selected, the list is absent or the part is absent, the four properties are removed. The values are physical (left, top), so a host in RTL uses `inset-inline-start` with its own arithmetic or `right` from the width; the controller does not interpret direction.

The indicator never delays selection (the properties are written after `aria-selected`, in the same task) and never reads or writes selection. A host animation on the indicator element does not hold a panel in `exiting` (the indicator is not a panel descendant). If P-2 is declined, `indicator` becomes a plain host element, nothing is measured and `styleOwnership` stays `[]`; TABS-010 reduces to its non-geometry rows and TABS-110 is dropped (11.2).

## 7. DOM ownership and semantics

### 7.1 Ownership table

Every controller write goes through `life.attr` or `life.style`: restored on destroy only if the current value still equals the last write, preserving a later host write (K28; conditional restore). The controller creates no element, moves no element, replaces no host content, writes no class and no inline style except 7.5.

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root (`ui-tabs`) | `id`, `class`, `dir`, `lang`, `hidden`, `inert`, option attributes (`value`, `default-value`, `activation`, `orientation`, `disabled`, `panel-mount`), children | `data-ui-root`, `data-ui-ready` (element only), `data-orientation` (legacy alias), `data-ui-orientation`, `data-ui-state` (`disabled`, `empty`) | focus, text selection | conditional restore of each |
| `list` | `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `dir`, children | `role="tablist"`, `aria-orientation`, `data-ui-orientation` | focus, scrolling, direction | conditional restore. A host `role` is overwritten and restored to the host's value |
| `tab` | `data-ui-key` / `data-ui-value`, `data-ui-text`, `data-ui-disabled`, `data-ui-gated`, native `disabled` (unless gated), host `aria-disabled`, `id`, `type`, `href` and the other `<a>` attributes, `aria-label*`, content | `role="tab"`, `aria-selected`, `aria-controls`, `aria-disabled="true"` (its own, only when disabled by option or group and not host-disabled), `tabindex`, `id` (generated only when missing), `data-active` and `data-label` (legacy compat, 7.4), `data-ui-state` (`selected`, `disabled`, `pressed`), `disabled` (gated tabs only) | activation (click), link navigation, focus | conditional restore; generated ids removed |
| `panel` | `data-ui-key` / `data-ui-value`, `id`, `aria-label*`, content, a host `inert`, an initial `hidden` | `role="tabpanel"`, `aria-labelledby` (unless host-authored), `id` (generated only when missing), `tabindex` (selected panel without tabbable descendants only), `hidden`, `inert`, `data-ui-transition` | focus, form state, visibility | conditional restore. After destroy the panel returns to its pre-attachment `hidden`, `inert` and `tabindex` unless the host wrote since |
| `panels` | everything | nothing | none | none |
| `indicator` | the element, its content, `aria-hidden` | `--ui-tabs-indicator-left`, `-top`, `-width`, `-height` (P-2) | none | conditional restore (7.5) |

### 7.2 The disabled-state loop and how it is broken

The controller writes `aria-disabled="true"` on tabs disabled by option or group, and the host may also author `aria-disabled="true"` as its own signal. Reading the attribute back would turn the controller's write into a host signal. The controller keeps the set of tabs on which it wrote `aria-disabled` (context `ownedDisabled`) and classifies a tab as host-disabled only if `aria-disabled="true"` is present **and the controller did not write it** (or the host rewrote it after the controller's last write). The `isDisabled` classifier passed to `scanCollection` implements this; `CollectionItem.disabled` is not used directly. When `disabledKeys` stops containing a key the controller removes its own write only if the current value still equals what it wrote. The same bookkeeping (`ownedInert`) keeps a host-authored `inert` on a panel from being removed when the panel becomes selected.

### 7.3 Semantics, focus and input (summary)

- Roles: `list` is `tablist`, each `tab` is `tab`, each `panel` is `tabpanel`. A tab's `aria-selected` is `"true"` for the effective value and `"false"` for the rest (also when nothing is selected). `aria-orientation` is on the list.
- One tab stop (6.5). Arrows, Home, End and typeahead move focus (6.3, 6.4); Enter and Space activate the focused tab; selection follows focus only in automatic mode.
- RTL: arrow meaning uses the resolved direction of `list`; Home and End are first and last in document order in both directions.
- IME and shortcuts: composing keys and Ctrl, Meta or Alt combinations are never typeahead and never navigation.
- Pointer: a press focuses the tab; mousedown on a disabled tab is default-prevented.
- Touch: tap selects; a scroll gesture cancels the press and selects nothing.
- The component announces nothing (no live region); it never injects nodes into the document (decision D-005).

### 7.4 Legacy compatibility outputs (preserved CSS)

The preserved stylesheet (`src/styles/advanced.css`) selects `.ui-tabs[data-orientation='vertical']`, `.ui-tab[data-active]`, `.ui-tab[aria-current='page']`, `.ui-tab:disabled` and `.ui-tab::after { content: attr(data-label) }`. To keep it working the controller continues to write, as derived outputs that are never inputs or authorities:

- root `data-orientation`: always (`horizontal` or `vertical`), from the orientation option;
- tab `data-active` (empty-string value): present exactly on the selected tab; absent otherwise;
- tab `data-label`: the tab's normalised visible text content (`textContent`, whitespace collapsed and trimmed); removed when the text is empty. The `::after` rule uses it to reserve the selected font weight so neighbouring tabs do not move when selection changes. (`data-ui-text` does not change it: the reserved width follows what is drawn.)

`.ui-tab:disabled` keeps working for native disabled buttons. An `aria-disabled` or `data-ui-disabled` tab is not matched by it; hosts add `[aria-disabled='true']` to their CSS (13.6, B-9). The new canonical selectors are `[aria-selected='true']`, `[data-ui-state~='selected']`, `[data-ui-state~='disabled']`, `[data-ui-orientation]`, `[data-ui-transition]`, `[hidden]` and `[inert]`.

### 7.5 Style ownership

| Selector | Properties | Written when |
| --- | --- | --- |
| `[data-ui-part="indicator"]` | `--ui-tabs-indicator-left`, `--ui-tabs-indicator-top`, `--ui-tabs-indicator-width`, `--ui-tabs-indicator-height` | P-2 only; after commits and refreshes that changed layout inputs, and on `ResizeObserver` reports |

Without P-2 the spec's `styleOwnership` is `[]`. In both cases the controller writes no inline style on tabs, panels, list or root; `hidden` and `inert` are attributes. Scrolling a focused tab into view is performed by the browser (`focus()`).

## 8. State machines

Flat machines only, one serial queue per owner, effects through the shared runner, no state outside a machine. Pure parsing, formatting, the resolution of 5.2, the disabled policy, navigation and the tabbable test are ordinary functions called by guards and effects. DOM reads (scanning, geometry, `activeElement`, `getAnimations`) happen in effects that report an observation as an event. The owners:

| Owner | Scope | Defined in | Resources |
| --- | --- | --- | --- |
| Element lifecycle (`detached`, `waiting`, `attaching`, `ready`, `failed`) | one per `ui-tabs` | `src/elements/base.ts` (existing, reused unchanged) | observer, scope |
| **T**, the tabs owner (`idle`, `focused`, `destroyed`) | one per attachment | 8.1 | delegated listeners on `list`, per-tab press handles, typeahead timer |
| **P**, the panel presence owner (`unmounted`, `hidden`, `entering`, `active`, `exiting`, `stopped`) | one per panel key | 8.2 | one animation wait (an operation) at a time |
| **I**, the indicator owner (`off`, `on`, `stopped`) | one per attachment, only with P-2 | 8.3 | one `ResizeObserver` |
| Press (`idle`, `pointer-inside`, `pointer-outside`, `keyboard`, `stopped`) | per tab | `press.ts` (existing) | as there |

**Messages between owners** (all through `send`, never shared flags). T creates a P for each key that appears among its tabs or panels and sends it `ELEMENT`, `SELECT` and `BEGIN`; P answers T with `SETTLED{key, gen}` when an exit ends or its panel disappears during an exit; T sends I `PART` and `TARGET`. Independent lifecycles are not multiplied into T: an exit animation of one panel, an entry animation of another and the indicator's observer each live in their own owner.

**Data flow of one commit** (the order is part of the contract). Request accepted, or recovery, or host `update()` with a new value → T commits (context) → projection of tabs and list (`aria-selected`, `tabindex`, tokens, legacy outputs) → focus recovery out of the outgoing panel (6.7, before any panel write) → `ELEMENT`/`SELECT` messages to the two affected P owners (they write `inert`, `hidden`, `data-ui-transition`) → `ui-value-change` → `BEGIN` to the same P owners (they start their animation waits now, so host-started animations count) → `TARGET` to I → descriptor emission (`ui-view-change`, lazy mode only). A throw from a host listener does not skip later effects: the runner continues and rethrows after the step (shared runtime behaviour).

### 8.1 Machine T (tabs)

Context: `options` (complete normalised snapshot), `controlled` (fixed), `committed` (string or null: the controlled value, or the uncontrolled desired key), `pending` (`{serial, value, reason}` or null, controlled only), `outstanding` (`{serial, value}` or null, uncontrolled only), `serial` (request counter), `collection` (immutable snapshot: ordered tab entries `{key, element, text, hostDisabled, link, label}`, panels by key, `signature`, `empty`, `settled`), `focusedKey`, `lostFocus` (the focused key recorded when a `focusout` with a null `relatedTarget` arrives; cleared at the next reconcile or task), `pressedKey`, `spaceKey` (a link tab whose Space keydown was seen), `exiting` (map key to generation, for descriptors), `revision`, `acknowledged`, `lastView` (signature of the last published descriptor), `ownedDisabled`, `ownedInert`, `ownedLabelled`, `reported` (last dynamic-invalid message).

Events: `UPDATE{options}`, `ACK{revision}`, `REFRESH`, `COLLECTION{snapshot | error, dom}` (`dom` is the observation `{activeInsideList, activeInsidePanel: key|null, activeIsBodyOrOutside}` made by the `scan` effect), `FOCUS_IN{key|null, related}`, `FOCUS_OUT{leaving}`, `NAVIGATE{move, event}`, `TYPE{char, event}`, `PRESS{key, on}`, `ACTIVATE{key, kind, event}`, `SPACE_DOWN{key, event}`, `SPACE_UP{key}`, `REQUEST_DONE{serial, cancelled}`, `SETTLED{key, gen}`, `FOCUS_KEY{key}`, `DESTROY`.

Effects: `scan` (read the DOM, send `COLLECTION`), `project` (write every owned attribute and token from the snapshot, only on change), `focusDom{key | tabStop, preventScroll}`, `recoverFocus{from, to}`, `request{serial, request}` (call the host, then send `REQUEST_DONE`), `change{value, reason}`, `action{detail}`, `panels{messages}`, `begin` (send `BEGIN`), `indicator{key}`, `view{reason}`, `search{char}`, `clickLink{key}`, `pressUpdate`, `reportError{error}`.

Invariants: `focusedKey` is null or the key of a present tab (after each commit); at most one tab holds `tabindex="0"`; the effective value (5.2) is null or the key of a present tab; no panel except the effective one is neither hidden nor inert for longer than its exit presence; `pending` is non-null only when `controlled`; `serial` strictly increases; `acknowledged <= revision`.

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| (attach) | initial `UPDATE`, then `scan` | options valid | `idle` | options, `controlled`, `committed` (controlled: `value`; else `defaultValue`) | `project`, `scan` | accepted |
| `idle`, `focused` | `UPDATE` | options valid, control mode unchanged | same | options replaced; controlled `value` defined: if it equals `pending.value` commit it and emit one change with the pending reason, else if it differs from the effective value set it silently and clear `pending`; `pending` cleared once committed or replaced; uncontrolled: `committed` untouched | `project`, `scan` (policy changed), `panels`, `indicator`, `view` (reason `options` when the descriptor changed), `change` if accepted | accepted |
| `idle`, `focused` | `UPDATE` | control mode differs from the first attachment | same | none | none (the handle throws `TypeError`) | rejected: control mode cannot change during an attachment |
| `idle`, `focused` | `UPDATE` | an option is invalid | same | none | none (the handle throws `TypeError` before sending) | rejected: invalid options |
| `idle`, `focused` | `ACK{revision}` | `revision === context.revision` and `> acknowledged` | same | `acknowledged = revision` | none | accepted |
| `idle`, `focused` | `ACK{revision}` | otherwise | same | none | none | ignored: obsolete or unknown view revision |
| `idle`, `focused` | `REFRESH` | none | same | none | `scan` | accepted |
| `idle`, `focused` | `COLLECTION{snapshot}` | valid | `focused` if `dom.activeInsideList`, else `idle` | `collection` replaced; first non-empty collection sets `settled`; uncontrolled: effective value re-resolved (5.2) and committed if it changed (recovery, `reason: 'recovery'` after `settled`); `focusedKey` recovered by 6.5; `lostFocus` honoured; `exiting` entries for removed panels dropped | `project`, `recoverFocus` (if the effective value changed), `panels` (create or stop P owners, `ELEMENT`, `SELECT`), `change` (recovery only), `begin`, `indicator`, `view` (reason `collection`, or `initial` on the first), `focusDom` (when the list was focused and DOM focus is on `body` or outside because of removal) | accepted |
| `idle`, `focused` | `COLLECTION{error}` | message differs from `reported` | same | `reported` = message; collection unchanged | `reportError` | accepted (dynamic invalid input) |
| `idle`, `focused` | `COLLECTION{error}` | message equals `reported` | same | none | none | ignored: already reported |
| `idle`, `focused` | `COLLECTION{snapshot}` | `reported` non-null | same | `reported` = null | as the valid row | accepted (recovered) |
| `idle` | `FOCUS_IN{key}` | the tab is present and eligible | `focused` | `focusedKey` = key | `project` (tab stop); if automatic, nothing is selected, the tab is eligible and `related` is outside the list: `request` (reason `focus`) | accepted |
| `idle` | `FOCUS_IN{key}` | the tab is disabled or absent | `focused` | none | none | ignored: not focusable |
| `focused` | `FOCUS_IN{key}` | key differs from `focusedKey`, eligible | `focused` | `focusedKey` = key | `project` | accepted |
| `focused` | `FOCUS_IN{key}` | key equals `focusedKey` or the tab is disabled | `focused` | none | none | ignored: unchanged |
| `focused` | `FOCUS_OUT{leaving: true}` | none | `idle` | `lostFocus` = `focusedKey` when `relatedTarget` is null; `spaceKey` cleared | `project`; a `scope.task` that clears `lostFocus` if no reconcile did | accepted |
| `focused` | `FOCUS_OUT{leaving: false}` | none | `focused` | none | none | ignored: focus stayed inside |
| `idle` | `FOCUS_OUT` | any | `idle` | none | none | ignored: not focused |
| `idle` | `NAVIGATE`, `TYPE` | any | `idle` | none | none | ignored: not focused |
| `focused` | `NAVIGATE{move}` | an eligible target exists (6.3; wrap per option) | `focused` | `focusedKey` = target | `project`, `focusDom`; automatic and target key differs from the effective value: `request` (reason `focus`) | accepted; the adapter prevents the key |
| `focused` | `NAVIGATE{move}` | no eligible target | `focused` | none | none | ignored: no target (key not prevented) |
| `focused` | `TYPE{char}` | a match exists | `focused` | `focusedKey` = match | `search`, `project`, `focusDom`; automatic request as for navigation | accepted |
| `focused` | `TYPE{char}` | no match | `focused` | none | `search` clears the buffer | ignored: no match |
| `idle`, `focused` | `PRESS{key, on}` | the tab is present | same | `pressedKey` = key or null | `project` (token `pressed`) | accepted |
| `idle`, `focused` | `ACTIVATE{key}` | the tab is absent or disabled | same | none | none | rejected: not activatable |
| `idle`, `focused` | `ACTIVATE{key}` | key equals the effective value, tab is a button | same | none | none | ignored: unchanged |
| `idle`, `focused` | `ACTIVATE{key}` | key equals the effective value, tab is a link | same | none | `action` | accepted (action only, 6.6) |
| `idle`, `focused` | `ACTIVATE{key}` | key differs, tab is a button or an eligible link, uncontrolled | same | `serial` + 1; `outstanding` = `{serial, value}` | `request`; for a link, `action` after `REQUEST_DONE` | accepted |
| `idle`, `focused` | `ACTIVATE{key}` | key differs, controlled | same | `serial` + 1; `pending` = `{serial, value, reason}` (replaces an earlier one) | `request`; for a link, `action` | accepted |
| `idle`, `focused` | `ACTIVATE{key}` | key differs, link activation not eligible for selection (modified, `_blank`, `download`) | same | none | `action` only | accepted |
| `idle`, `focused` | `REQUEST_DONE{serial, cancelled: false}` | uncontrolled, serial is the outstanding one | same | `committed` = value; `outstanding` cleared | commit order of the data flow (above): `project`, `recoverFocus`, `panels`, `change`, `begin`, `indicator`, `view` | accepted |
| `idle`, `focused` | `REQUEST_DONE{serial, cancelled: true}` | uncontrolled, serial current | same | `outstanding` cleared | none | rejected: the host cancelled the request |
| `idle`, `focused` | `REQUEST_DONE{serial}` | controlled, serial equals `pending.serial` | same | none | none | ignored: waiting for the host |
| `idle`, `focused` | `REQUEST_DONE{serial}` | serial is not current (an `UPDATE` or a newer request intervened) | same | none | none | ignored: stale request |
| `focused` | `SPACE_DOWN{key}` | the tab is an eligible link and no typeahead is active | `focused` | `spaceKey` = key | none (the adapter prevents the key) | accepted |
| `focused` | `SPACE_UP{key}` | `spaceKey === key` and `focusedKey === key` | `focused` | `spaceKey` = null | `clickLink` (the click arrives as `ACTIVATE`) | accepted |
| `focused` | `SPACE_UP{key}` | otherwise | `focused` | `spaceKey` = null | none | ignored: no matching keydown |
| `idle`, `focused` | `SETTLED{key, gen}` | `exiting[key] === gen` | same | `exiting` entry removed | `view` (reason `presence`, lazy mode) | accepted |
| `idle`, `focused` | `SETTLED{key, gen}` | stale generation | same | none | none | ignored: stale exit |
| `idle`, `focused` | `FOCUS_KEY{key}` | present and eligible | `focused` | `focusedKey` = key | `project`, `focusDom` | accepted |
| `idle`, `focused` | `FOCUS_KEY{key}` | otherwise | same | none | none | rejected: not focusable |
| `idle`, `focused` | `DESTROY` | none | `destroyed` | cleared | stop every P and I owner (waits and observer cancelled), `life.destroy()` (restores owned writes) | accepted |
| `destroyed` | any | none | `destroyed` | none | none | ignored: destroyed (a late callback is counted by the stopped owner) |

**Effect ordering for a request.** `ACTIVATE` is committed (serial, `pending` or `outstanding`) before its `request` effect runs; the effect dispatches the host event; after it returns it sends `REQUEST_DONE`. A host that updates synchronously inside the listener causes an `UPDATE` that is queued behind the running step and runs before `REQUEST_DONE`; the stale `REQUEST_DONE` is then recognised by its serial. A host handler that calls `update()`, `refresh()` or `destroy()` from inside any event enqueues behind the running step and never observes a half-committed state. For a link, `ui-action` follows `REQUEST_DONE` so that it sees the committed state.

**Native observations, not duplicated.** Focus is read from the DOM (`focusin`, `focusout`, `document.activeElement` inside `scan`); T holds no second focus flag that can disagree. Link activation, native `disabled`, direction and animation lists are read from the platform when needed and never cached across events.

### 8.2 Machine P (panel presence, one per key)

Context: `key`, `element` (the observed panel or null), `selected`, `animate` (a selection has happened since the first resolution, so the next show enters), `gen` (strictly increasing; the generation of the wait in flight), `started` (the wait for `gen` was begun). Effects: `project{hidden | visible | entering | exiting}` (writes `hidden`, `inert` and `data-ui-transition` through `life.attr`, never a host-authored `inert`; section 7.1), `wait{gen}` (`waitForAnimations`, whose completion sends `DONE{gen}`), `cancel` (cancel the wait operation), `restore` (restore the old element's three attributes), `settled{key, gen}` (message to T), `release`.

Events: `ELEMENT{element | null}`, `SELECT{on, animate}`, `BEGIN`, `DONE{gen}`, `STOP`.

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `unmounted` | `ELEMENT{el}` | not selected | `hidden` | `element` = el | `project` hidden | accepted |
| `unmounted` | `ELEMENT{el}` | selected, `animate` false | `active` | `element` = el | `project` visible | accepted |
| `unmounted` | `ELEMENT{el}` | selected, `animate` true | `entering` | `element` = el; `gen` + 1; `started` false | `project` entering | accepted |
| `unmounted` | `ELEMENT{null}` | none | `unmounted` | none | none | ignored: already unmounted |
| `unmounted` | `SELECT{on, animate}` | none | `unmounted` | `selected` = on; `animate` kept or set | none | accepted |
| `hidden` | `SELECT{on: true, animate: false}` | none | `active` | `selected` | `project` visible | accepted |
| `hidden` | `SELECT{on: true, animate: true}` | none | `entering` | `selected`; `animate`; `gen` + 1; `started` false | `project` entering | accepted |
| `hidden` | `SELECT{on: false}` | none | `hidden` | none | none | ignored: already hidden |
| `hidden` | `ELEMENT{null}` | none | `unmounted` | `element` null | `restore` | accepted |
| `hidden` | `ELEMENT{other}` | element differs | `hidden` | `element` = other | `restore` (old), `project` hidden | accepted |
| `entering` | `BEGIN` | `started` false | `entering` | `started` true | `wait{gen}` | accepted |
| `entering` | `BEGIN` | `started` true | `entering` | none | none | ignored: already waiting |
| `entering` | `DONE{gen}` | `gen` is current | `active` | none | `project` visible (clears the transition) | accepted |
| `entering` | `DONE{gen}` | stale | `entering` | none | none | ignored: stale completion |
| `entering` | `SELECT{on: false}` | none | `exiting` | `selected`; `gen` + 1; `started` false | `cancel`, `project` exiting | accepted |
| `entering` | `SELECT{on: true}` | none | `entering` | none | none | ignored: already selected |
| `entering` | `ELEMENT{null}` | none | `unmounted` | `element` null | `cancel`, `restore` | accepted |
| `entering` | `ELEMENT{other}` | element differs | `entering` | `element` = other; `gen` + 1; `started` false | `cancel`, `restore` (old), `project` entering | accepted |
| `active` | `SELECT{on: false}` | none | `exiting` | `selected` false; `gen` + 1; `started` false | `project` exiting | accepted |
| `active` | `SELECT{on: true}` | none | `active` | none | none | ignored: already selected |
| `active` | `ELEMENT{null}` | none | `unmounted` | `element` null | `restore` | accepted |
| `active` | `ELEMENT{other}` | element differs | `active` | `element` = other | `restore` (old), `project` visible | accepted |
| `exiting` | `BEGIN` | `started` false | `exiting` | `started` true | `wait{gen}` | accepted |
| `exiting` | `BEGIN` | `started` true | `exiting` | none | none | ignored: already waiting |
| `exiting` | `DONE{gen}` | `gen` is current | `hidden` | none | `project` hidden, `settled{key, gen}` | accepted |
| `exiting` | `DONE{gen}` | stale | `exiting` | none | none | ignored: stale completion (the panel was selected again) |
| `exiting` | `SELECT{on: true}` | `animate` | `entering` | `selected` true; `gen` + 1; `started` false | `cancel`, `project` entering | accepted |
| `exiting` | `SELECT{on: false}` | none | `exiting` | none | none | ignored: already exiting |
| `exiting` | `ELEMENT{null}` | none | `unmounted` | `element` null | `cancel`, `restore`, `settled{key, gen}` | accepted |
| `exiting` | `ELEMENT{other}` | element differs | `hidden` | `element` = other | `cancel`, `restore` (old), `project` hidden, `settled` | accepted |
| any | `STOP` | none | `stopped` | cleared | `cancel`, `restore`, `release` | accepted |
| `stopped` | any | none | `stopped` | none | none | ignored: stopped (counted as a late callback) |

`project` is idempotent: every attribute is written only on change. The attributes of a panel with no tab (orphan) are written by the same rows with `selected` false. The roles, labels and `tabindex` of a panel are written by T's `project` (7.1); P writes only the three presence attributes.

### 8.3 Machine I (indicator, P-2)

Context: `element` (the `indicator` part or null), `tab`, `list`, `key`. Effects: `measure` (read both rectangles), `write{left, top, width, height | null}` (through `life.style`), `observe{targets}` (one `ResizeObserver` over `list` and every tab, rebuilt on a change of targets), `unobserve`.

| State | Event | Guard | Next | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `off` | `PART{element}` | element present | `on` | `element` | `observe`, `measure`, `write` | accepted |
| `off` | `PART{null}`, `TARGET`, `RESIZE`, `MEASURE` | any | `off` | `TARGET` stores key, tab and list | none | ignored: no indicator part |
| `on` | `TARGET{key, tab, list}` | targets or key changed | `on` | stored | `observe` (if targets changed), `measure`, `write` | accepted |
| `on` | `TARGET{key: null}` | none | `on` | stored | `write` null (properties removed) | accepted |
| `on` | `RESIZE` | none | `on` | none | `measure`, `write` (only if a value changed) | accepted |
| `on` | `MEASURE` | none | `on` | none | `measure`, `write` | accepted |
| `on` | `PART{null}` | none | `off` | `element` null | `write` null, `unobserve` | accepted |
| `on` | `PART{other}` | element differs | `on` | `element` = other | `write` null on the old element, `measure`, `write` | accepted |
| any | `STOP` | none | `stopped` | cleared | `unobserve`; the lifetime restores the writes | accepted |
| `stopped` | any | none | `stopped` | none | none | ignored: stopped |

### 8.4 Element adapter

`TabsElement extends UiElement<TabsOptions, TabsHandle>`:

- `family = 'tabs'`; `attributeOptions`: `value` (string), `default-value` (string), `activation` (enum), `orientation` (enum), `panel-mount` (enum), `disabled` (boolean). `observedSubtreeAttributes`: `data-ui-text`, `data-ui-disabled`, `data-ui-gated`, `aria-disabled`, `href` (3.2).
- `partsComplete()`: at least one `list` part is present (owned). `structure()`: `[list]`, so replacing the list part destroys and reattaches (a reattach is a new attachment: 2.5). Tabs, panels, indicator and `panels` are never required; they arrive through the base's mutation reconcile.
- `attachController(options)`: `attachTabs(this, options)`; a `CollectionError` or `TabsStructureError` from attach is what the base reports.
- `eventOptions()`: callbacks that `emit` (3.4): `onValueChange` (returns the `ui-value-request` result, so `preventDefault()` refuses), `onValueCommit`, `onAction` (dispatched on `detail.element`), `onViewChange`.
- `preserve(handle, options)`: uncontrolled only: `{ defaultValue: handle.value }`, so the committed value survives disconnect and reconnect (a recovery on the new attachment follows the normal fallback if the tab is gone). Nothing for controlled. Focus, `pending`, `outstanding`, presence phases, descriptor revisions and the typeahead buffer are not preserved.
- Commands proxy to the handle: `focusKey`, `refresh(argument?)`; readouts `value`, `focusedKey`, `viewRevision`, `acknowledgedRevision`. The old `show()` and `hide()` are removed.
- Registered once with `register('ui-tabs', TabsElement)`. The module imports nothing that touches React, Redux or CSS. `TabsElement` stays the exported class name.

### 8.5 Initialisation, update, disconnect and stale work

`attachTabs(root, options)`: validate options (throw `TypeError`); `lifetime(root, 'tabs')`; scan the DOM (throws `CollectionError` or `TabsStructureError` after destroying the lifetime); create owner T; register the delegated listeners on `list` (`focusin`, `focusout`, `keydown`, `keyup`, `mousedown`) as counted listeners; create one press handle per tab in a per-tab child scope; create I if an indicator part exists; send T the initial `UPDATE`; the first `COLLECTION` creates the P owners. Everything is acquired through the lifetime or a child scope.

Disconnect destroys the attachment (the base sends `DESTROY` through `release`): T stops every P and I owner, destroys every press handle, cancels animation waits and the observer, and the lifetime restores its writes. Reconnect creates a new attachment with a new serial space, new owners, no pending request, no exit in progress, descriptor revision 0 and the preserved uncontrolled value. A completion, timer, observer report or event that arrives for a destroyed attachment reaches a stopped owner or an `ignored` row and is counted as a late callback; it cannot change a replacement attachment on the same element or with the same ids or keys. `refresh({ viewRevision })` on the handle sends `ACK` first and `REFRESH` second, so the acknowledgement refers to the revision the host saw before the scan could publish a newer one. A handle returned by an earlier `attachTabs` on the same root is dead after `destroy()`: `update` and `refresh` do nothing, `focusKey` returns `false`, and none of them can reach the replacement.

## 9. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| Root (element) | `data-ui-ready="true\|false"` | Attachment readiness | element lifecycle | none |
| Root | `data-ui-state="disabled"` | The `disabled` option (whole list) | options | each tab's `aria-disabled` |
| Root | `data-ui-state="empty"` | No tabs | T `collection.empty` | none |
| Root, `list` | `data-ui-orientation="horizontal\|vertical"` | The orientation option | options | `aria-orientation` on `list` |
| Root | `data-orientation` | Legacy alias of the orientation (always written) | options | preserved CSS (7.4) |
| Tab | `aria-selected="true\|false"` | Committed selection | T | `data-ui-state` token `selected` |
| Tab | `data-ui-state` tokens `selected`, `disabled`, `pressed` | selected: the effective value; disabled: 6.1; pressed: an active press on that tab | T, press service | `aria-selected`, `aria-disabled` |
| Tab | `data-active` | Legacy alias of selected (present on the selected tab) | T | preserved CSS (7.4) |
| Tab | `data-label` | Normalised text, for width reservation | tab text | preserved CSS (7.4) |
| Tab | `aria-controls` | The id of its present panel | collection | none |
| Tab | `tabindex` | `0` on the tab stop, `-1` otherwise | T | the roving tab stop |
| Panel | `hidden`, `inert` | Inactive and exited, or inactive (inert at once, hidden after exit) | P | native |
| Panel | `data-ui-transition="entering\|exiting"` | Presence phase while it lasts (registered extension, decision D-015) | P | `Element.getAnimations()` |
| Panel | `aria-labelledby`, `tabindex` | 6.7 | T | `role="tabpanel"` |
| Indicator | four custom properties | 6.10 (P-2) | I | none |

Not projected, by decision: hover (`:hover`), focus (`:focus`, `:focus-within`, `:focus-visible`: the source's `data-hovered`, `data-focused`, `data-focus-visible` are native pseudo-classes here), `data-ui-activity` and `data-ui-result` (Tabs performs no host operation it can observe: a lazy panel's loading is the host's), a state token on panels (the native `hidden` and `inert` are the state). The common token `pressed`, `selected`, `disabled`, `empty` and the extensions `data-ui-orientation` and `data-ui-transition` already exist; no new extension is needed. The Tabs root carries `empty` when it has no tabs: the token is defined here as "no `tab` part is present" (the shared rules ask each family to define `empty`).

## 10. Resource ownership and cleanup

| Resource | Owner | Ends on |
| --- | --- | --- |
| Delegated listeners on `list` (`focusin`, `focusout`, `keydown`, `keyup`, `mousedown`) | lifetime | destroy |
| Per-tab press handle (six listeners and one press machine each; document `pointermove`, `pointerup`, `pointercancel` while a press is down) | the tab's child scope | tab removed, destroy |
| Typeahead buffer timer (1000 ms) | the attachment scope | reset, destroy |
| Per-panel animation wait (an operation, plus its timers if any) | the panel owner's child scope | done, superseded (new generation), panel removed, destroy |
| `ResizeObserver` (P-2) | the indicator owner's child scope | rebuilt on target changes, destroy |
| `scope.task` clearing `lostFocus` | the attachment scope | fires, destroy |
| Generated ids, `aria-*`, `tabindex`, `hidden`, `inert`, `data-*` writes, indicator custom properties | lifetime (`life.attr`, `life.style`) | destroy (conditional restore) |
| Machines (T, one P per key, I) | counted `machines` | owner stopped |

A leak is a failure of `expectReleased` (every count zero after the fixture is cleared) and of the explicit black-box regressions in section 11 (TABS-013), which prove that after removal: the typeahead timer does not fire, document pointer events are not suppressed by an abandoned press, a finished host animation does not mutate anything, a late `refresh({viewRevision})` reaches nothing, and a replacement Tabs with the same ids and keys receives nothing from the old one.

## 11. Acceptance matrix

### 11.1 Spec conventions

One file, `tests/browser/tabs.spec.js`, plain JavaScript, using `componentFile` with `entry: '/build/elements/tabs.js'`, `tags: ['ui-tabs']`, `controlledClock: true` (typeahead timer), `styleOwnership` (`[]` without P-2; with P-2 the four indicator properties of 7.5) and `verifyReleased: expectReleased`. Test port 43243, output `test-results/tabs`. Direct-attachment cases import `/build/behaviours/tabs.js` and may call `destroy()`; they are separate from the element cases, which rely on disconnection. Cases are named tests whose titles start with the requirement ID. A row's `n` is the number of generated cases it stands for, each with a distinct title.

**Fixtures** (strings built in the spec; none touches private state). All contain only content and attributes: no `style`, no `<style>`, no scripts. Every `<button>` tab has `type="button"`.

| Name | Content |
| --- | --- |
| `F-basic` | `<ui-tabs>` with a `list` (`aria-label="Settings"`) of three tabs `a`, `b`, `c` (text Alpha, Beta, Gamma; ids `ta`, `tb`, `tc`) and three panels (ids `pa`, `pb`, `pc`; text "Alpha panel" and so on) |
| `F-five` | the same with five tabs `a` to `e` (Alpha to Epsilon). Disabled sets are applied per case |
| `F-vertical` | `F-basic` with `orientation="vertical"` and a `<br>` after each tab, so the unstyled tabs stack (the layout guard asserts three distinct `top` values) |
| `F-rtl` | `F-basic` with `dir="rtl"` on the root |
| `F-links` | the tabs are `<a href="#pa">`, `#pb`, `#pc` (hash targets only, so navigation stays on the page; the spec restores `location.hash` through `suite.trackHostCleanup`) |
| `F-rich` | panels containing an `<input name="x">`, a `<textarea>`, a `<select>`, a `<button>`, a disabled button, a `contenteditable` span and a `tabindex="-1"` span, so that the tabbable rule of 6.7 has every case |
| `F-form` | `F-rich` inside a `<form id="f">` with a submit button outside the tabs, and `name`d inputs in two panels |
| `F-lazy` | `panel-mount="selected"` with only the selected panel in the DOM and a spec-defined host renderer (below) |
| `F-indicator` | `F-basic` plus `<span data-ui-part="indicator">` in the list (P-2) |
| `F-nested` | an outer `ui-tabs` (`o1`, `o2`) whose panel `o1` contains an inner `ui-tabs` (`i1`, `i2`) with its own list, tabs and panels |
| `F-two` | two sibling `ui-tabs` with the same keys `a`, `b` and no host ids |
| `F-legacy` | the old markup: `data-ui-value` keys, host ids, a gated disabled tab (`disabled data-ui-gated data-ui-disabled="true"`) |
| `F-direct` | a plain `<div id="root">` with the same parts, for `attachTabs` |

**Page-side helpers.** An event log: the `initialise` hook adds listeners for the four events of 3.4 on the element while it is detached and pushes `{type, detail, defaultPrevented, targetKey}` to `element.__log`, plus a `focusin`/`focusout` log with `relatedTarget` for the focus-recovery cases. Host patterns: `accept` (assign `.options` with the requested value), `refuse` (never assign), `delayed` (assign in a later task) and `sync` (assign inside the listener). `holdAnimation(panel)` starts `panel.animate([{opacity: 1}, {opacity: 0}], {duration: 600000})` and returns it, so a case finishes it at a chosen moment with `animation.finish()` or `cancel()`. `render(view)` is the lazy host renderer of 2.2, with options to defer, reorder or skip acknowledgements.

**Spec-defined elements** (registered once per file attempt, the reserved test tag rule of the browser contract): `ui-test-tabs-upgrade` (a subclass of the production class, defined after properties were set, for TABS-012).

**Input.** `real` input is Playwright `keyboard`, `mouse`, `touchscreen`. Sequential focus uses Playwright `Tab`; WebKit on macOS keeps buttons out of the Tab order (decision D-043), so the spec uses `Alt+Tab` there and says so in the case. A spike at the start of implementation reports per engine whether `touchscreen.tap` runs; an engine that cannot run a `real` touch row runs its `sim-pointer` twin and the report says so.

**Detached baseline and sequencing.** Every case ends through the harness cleanup (`innerHTML = ''`, microtasks, `expectReleased`). TABS-015 re-runs a fixed list of scenarios twice and in a reversed order. Animation-holding cases finish or cancel their animations before the cleanup, except the cases that prove a late finish after removal changes nothing.

Browser projects: `all` means Chromium, Firefox and WebKit, one first-run pass each, zero retries.

### 11.2 Matrix

Column `n` is the number of generated cases the row stands for. `Projects / evidence` lists the engines and the evidence label (1.2). A row marked **P-2** is dropped with that proposal.

**TABS-001 Manual activation is the default**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-001 | D-019 | default is manual | `F-basic`; focus Alpha; ArrowRight | focus is on Beta; `aria-selected` stays on Alpha; panel Alpha shown, Beta hidden; no request | all, real | TABS-001 manual is the default: arrows move focus only | 1 |
| TABS-001 | native activation | Enter on an unselected tab | focus Beta, Enter | one request `{value: 'b', reason: 'keyboard'}`; one change; Beta selected; panel Beta shown, Alpha hidden | all, real | TABS-001 Enter activates the focused tab once | 1 |
| TABS-001 | native activation | Space | focus Beta, Space | one request, reason `keyboard`; one change | all, real | TABS-001 Space activates the focused tab once | 1 |
| TABS-001 | repeated Enter | key held | focus Beta, hold Enter (repeat keydowns) | exactly one request | all, real | TABS-001 a held Enter requests once | 1 |
| TABS-001 | explicit manual | option and attribute | `activation: 'manual'` through `.options`, then through the attribute; ArrowRight | as the default | all, real | TABS-001 explicit manual behaves as the default | 2 |
| TABS-001 | focus is not selection | there and back | ArrowRight then ArrowLeft | selection unchanged; tab stop follows focus; no `ui-*` event | all, real | TABS-001 moving focus away and back emits nothing | 1 |
| TABS-001 | already selected | Enter on the selected tab | focus Alpha, Enter | no request, no change | all, real | TABS-001 activating the selected tab requests nothing | 1 |
| TABS-001 | sequential entry | Tab from outside | focus a sentinel before the list, Tab; then ArrowRight, Tab out, Shift+Tab back | first entry lands on the selected tab (not the first); after leaving from Beta the tab stop is Beta | all, real | TABS-001 sequential entry lands on the tab stop | 2 |
| TABS-001 | controlled manual | host answers | controlled `value: 'a'`; ArrowRight (nothing); Enter on Beta; `accept` | no request from the arrow; one request on Enter; after accept Beta selected | all, real | TABS-001 controlled manual: navigation requests nothing, activation requests once | 1 |

**TABS-002 Automatic activation and controlled refusal**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-002 | `keyboardActivation: automatic` | uncontrolled | `activation: 'automatic'`; focus Alpha; ArrowRight | one request `{value: 'b', reason: 'focus'}`; commit; Beta selected; panel Beta shown; one change | all, real | TABS-002 automatic activation requests on navigation and commits | 1 |
| TABS-002 | controlled refusal | host never assigns | controlled `value: 'a'`, `refuse`; ArrowRight | one request; Alpha still selected and its panel shown; Beta focused but not selected; no panel inconsistent (exactly one tabpanel visible) | all, real | TABS-002 controlled refusal keeps selection and panels consistent | 1 |
| TABS-002 | controlled acceptance, delayed | host assigns later | as above, `delayed` | no change until the assignment; then Beta selected; one change with reason `focus` | all, real | TABS-002 controlled acceptance after a delay | 1 |
| TABS-002 | controlled acceptance, synchronous | host assigns inside the listener | `sync` | one commit; one change; no second request | all, real | TABS-002 controlled acceptance inside the listener | 1 |
| TABS-002 | uncontrolled veto | `preventDefault()` | cancel the request | selection stays; focus moved; the next ArrowRight requests `c` | all, real | TABS-002 cancelling an uncontrolled request keeps the selection | 1 |
| TABS-002 | navigation onto the selected tab | no request | Alpha selected, focus Beta (manual setup), switch to automatic by `update`, ArrowLeft | no request (target equals value) | all, real | TABS-002 navigating onto the selected tab requests nothing | 1 |
| TABS-002 | Home and End | requests | focus Beta selected; Home, End | request `a` then request `c`, reason `focus` | all, real | TABS-002 Home and End request the endpoints | 2 |
| TABS-002 | wrap | past the end | focus Gamma selected; ArrowRight | request `a` | all, real | TABS-002 wrapping navigation requests the wrapped tab | 1 |
| TABS-002 | disabled skipped | next eligible | Beta disabled; Alpha selected; ArrowRight | request `c` | all, real | TABS-002 automatic activation skips disabled tabs | 1 |
| TABS-002 | pointer click | one request only | automatic; click Beta | one request, reason `pointer`; no second request from the focus the click causes | all, real | TABS-002 a click in automatic mode requests exactly once | 1 |
| TABS-002 | programmatic focus | no request | automatic; `tabB.focus()` from outside the list | no request; Beta is the tab stop | all, real | TABS-002 programmatic focus does not request selection | 1 |
| TABS-002 | entry with nothing selected | automatic | controlled `value: null`; Tab into the list | one request for the first eligible tab, reason `focus` | all, real | TABS-002 automatic entry with no selection requests the entry tab | 1 |
| TABS-002 | entry with nothing selected | manual | the same in manual mode | no request | all, real | TABS-002 manual entry with no selection requests nothing | 1 |
| TABS-002 | typeahead in automatic | one request | type `g` | request `c`, reason `focus` | all, real | TABS-002 typeahead follows automatic activation | 1 |

**TABS-003 Orientation, direction, Home and End, disabled tabs**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-003 | horizontal, LTR | arrows | `F-five`; focus Beta; Right, Left; Down, Up | Right goes to Gamma, Left back to Beta; Down and Up do nothing and are not default-prevented | all, real | TABS-003 horizontal LTR arrow mapping | 1 |
| TABS-003 | horizontal, RTL | mirrored | `F-rtl`-style five tabs; focus Beta; Left, Right | Left goes to Gamma, Right back to Beta | all, real | TABS-003 horizontal RTL arrow mapping | 1 |
| TABS-003 | vertical, LTR | four arrows | vertical; focus Beta; Down, Up, Right, Left | Down and Right go next; Up and Left go previous | all, real | TABS-003 vertical LTR answers to all four arrows | 1 |
| TABS-003 | vertical, RTL | reversed left and right | vertical RTL; Left, Right, Down, Up | Left next, Right previous, Down next, Up previous | all, real | TABS-003 vertical RTL arrow mapping | 1 |
| TABS-003 | Home and End | every orientation and direction | horizontal and vertical, LTR and RTL; Home, End | first and last tab in document order, independent of direction | all, real | TABS-003 Home and End select the document endpoints | 4 |
| TABS-003 | wrapping | default true | focus last; next; focus first; previous | wraps to first; wraps to last | all, real | TABS-003 focus wraps at both ends by default | 2 |
| TABS-003 | `shouldFocusWrap: false` | stops | focus last; Right; focus first; Left | focus unchanged; the key is not default-prevented | all, real | TABS-003 focus stops at the ends without wrapping | 2 |
| TABS-003 | disabled in the middle | skipped both ways | Gamma disabled; focus Beta; Right then Left | Right lands on Delta; Left back to Beta | all, real | TABS-003 disabled tabs are skipped in both directions | 2 |
| TABS-003 | disabled endpoints | Home and End | first and last disabled | Home goes to Beta, End to Delta | all, real | TABS-003 Home and End skip disabled endpoints | 2 |
| TABS-003 | all disabled | no target | every tab disabled; arrow keys on a programmatically focused `aria-disabled` tab | no focus change, no request | all, real | TABS-003 with every tab disabled navigation does nothing | 1 |
| TABS-003 | single eligible tab | wraps to itself | one tab enabled | arrows keep focus; no event | all, real | TABS-003 a single eligible tab does not move | 1 |
| TABS-003 | direction at event time | host flips `dir` | focus Beta; set `dir="rtl"` on the root; Right | now goes to previous | all, real | TABS-003 direction is read when the key is pressed | 1 |
| TABS-003 | orientation update | `update` switches | horizontal then `update({orientation: 'vertical'})`; Down | Down now navigates; `aria-orientation` and `data-ui-orientation` follow | all, real | TABS-003 changing orientation updates navigation and projections | 1 |
| TABS-003 | modifiers | ignored or accepted | Ctrl+Right, Meta+Right, Alt+Right; Shift+Right | the three are ignored (default not prevented); Shift+Right navigates | all, real | TABS-003 modifier keys: Shift navigates, Ctrl, Meta and Alt do not | 2 |
| TABS-003 | other keys | not handled | PageUp, PageDown, Escape | focus unchanged; defaults not prevented | all, real | TABS-003 Page and Escape keys are not handled | 1 |
| TABS-003 | composition | ignored | `sim-ime` keydown `Process`, `isComposing` ArrowRight | no movement | all, sim-ime | TABS-003 composing keys do not navigate | 1 |

**TABS-004 Controlled, default and invalid values**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-004 | fallback | no default | uncontrolled, nothing set | first eligible tab selected; its panel shown; no event | all, real | TABS-004 no default selects the first tab | 1 |
| TABS-004 | `defaultValue` | existing key | `default-value="b"`, then the option, then a number key `2` against tab `2` | Beta selected each time | all, real | TABS-004 default value selects its tab | 3 |
| TABS-004 | invalid default | unknown key | `defaultValue: 'zzz'` | first eligible tab; no event | all, real | TABS-004 an unknown default falls back to the first tab | 1 |
| TABS-004 | `defaultValue: null` | no preference | | first eligible tab | all, real | TABS-004 a null default is no preference | 1 |
| TABS-004 | first tab disabled | fallback skips | Alpha disabled | Beta selected | all, real | TABS-004 the fallback skips disabled tabs | 1 |
| TABS-004 | default names a disabled tab | stays selected | `defaultValue: 'b'`, Beta disabled | Beta `aria-selected="true"` and `aria-disabled="true"`; its panel shown; not focusable | all, real | TABS-004 a disabled default stays selected | 1 |
| TABS-004 | every tab disabled | first selected (SD-11) | all disabled, no default | first tab selected; panel shown; no tab stop | all, real | TABS-004 with every tab disabled the first tab is selected | 1 |
| TABS-004 | controlled valid | value names a tab | `value: 'c'` | Gamma selected; others not | all, real | TABS-004 a controlled value selects its tab | 1 |
| TABS-004 | controlled `null` | nothing selected | `value: null` | no `aria-selected="true"`; every panel hidden; one tab stop (first eligible) | all, real | TABS-004 a null controlled value selects nothing | 1 |
| TABS-004 | controlled unknown | nothing selected | `value: 'zzz'`, and the attribute `value=""` | as above | all, real | TABS-004 an unknown or empty controlled value selects nothing | 2 |
| TABS-004 | controlled disabled key | stays selected | `value: 'b'`, Beta in `disabledKeys` | Beta selected, disabled | all, real | TABS-004 a controlled disabled value stays selected | 1 |
| TABS-004 | external update sequence | a to b to null to c | controlled; four assignments | each projection follows; no events; `pending` irrelevant | all, real | TABS-004 external value updates reconcile without events | 1 |
| TABS-004 | defaults ignored | controlled `defaultValue` | `value: 'a'`, `defaultValue: 'c'` | Alpha | all, real | TABS-004 defaultValue is ignored when controlled | 1 |
| TABS-004 | defaults not reapplied | `update()` | uncontrolled on Beta (by click); `update({defaultValue: 'c'})` | still Beta | all, real | TABS-004 update does not re-apply defaultValue | 1 |
| TABS-004 | attribute precedence | explicit beats attribute | `.options.value = 'a'` with `value="c"`; later `setAttribute('value', 'b')` | Alpha first; then Beta (later attribute wins) | all, real | TABS-004 value precedence: option, then attribute, then later attribute change | 1 |
| TABS-004 | number keys | coerced | `value: 2` against tab `"2"`; `value: {}` | selected; the object throws `TypeError` and the state is unchanged | all, unit | TABS-004 numeric keys are strings and other types throw | 2 |

**TABS-005 Identifiers and relationships**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-005 | host ids | kept | `F-basic` with ids | every tab `aria-controls` is its panel id; every panel `aria-labelledby` its tab id; ids unchanged | all, real | TABS-005 host ids are preserved and linked | 1 |
| TABS-005 | generated ids | missing ids | `F-two` (no ids) | generated `ui-tabs-<n>` ids, unique in the document, linked both ways; removed after the fixture is cleared | all, real | TABS-005 missing ids are generated and unique | 1 |
| TABS-005 | id collision | skipped | an existing element has id `ui-tabs-1` | the generated ids avoid it | all, real | TABS-005 generated ids skip ids already in use | 1 |
| TABS-005 | two neighbouring tab sets | same keys | `F-two`; select `b` in the first | the second is unaffected; no cross reference between sets | all, real | TABS-005 two tab sets with the same keys do not cross-wire | 1 |
| TABS-005 | reorder | DOM reorder | move tab `c` before `a`, and panel `c` before `a` | collection order follows the DOM; relationships and ids unchanged; arrow order follows the new order | all, real | TABS-005 reordering keeps relationships and follows document order | 1 |
| TABS-005 | removal | tab and panel removed | remove tab `b` and panel `b` | `a` and `c` keep their relationships; no dangling `aria-controls` | all, real | TABS-005 removing a tab and its panel leaves the rest linked | 1 |
| TABS-005 | removal of the panel only | panel removed | remove panel `b` only | tab `b` loses `aria-controls`, remains selectable | all, real | TABS-005 a tab without its panel has no aria-controls | 1 |
| TABS-005 | panel added later | wired on refresh | add panel `b` back | `aria-controls` and `aria-labelledby` appear | all, real | TABS-005 a panel added later is wired | 1 |
| TABS-005 | host id change | `id` rewritten | change tab `a`'s id | the panel's `aria-labelledby` follows | all, real | TABS-005 a changed tab id is followed by its panel | 1 |
| TABS-005 | key rename | treated as remove and add | change a tab's and panel's key | relationships follow the new key; an uncontrolled selected tab renamed is a recovery | all, real | TABS-005 renaming a key is a removal and an addition | 1 |
| TABS-005 | orphan panel | no tab | add a panel with key `z` | hidden, inert, never selected | all, real | TABS-005 a panel with no tab stays hidden and inert | 1 |

**TABS-006 Retained inactive panels**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-006 | retained default | inactive panels | `F-rich`; read the DOM | inactive panels have `hidden` and `inert`; the selected panel has neither | all, real | TABS-006 inactive panels are hidden and inert | 1 |
| TABS-006 | local state | form values retained | type in the input of panel `a`, switch to `b` and back | the typed value, textarea text, select choice and checkbox state are intact | all, real | TABS-006 inactive panels keep their local form values | 1 |
| TABS-006 | submission | native form | `F-form`; fill inputs in `a` and `b`; submit | `FormData` holds both values; the hidden panel's control is submitted | all, real | TABS-006 a hidden panel's controls are submitted | 1 |
| TABS-006 | reset | native reset | change values in both panels; reset | both restored | all, real | TABS-006 native reset restores controls in inactive panels | 1 |
| TABS-006 | sequential focus | Tab from the tab | focus the selected tab, Tab repeatedly | focus visits the selected panel's tabbable controls, never an inactive one | all, real | TABS-006 inactive panels are excluded from sequential focus | 1 |
| TABS-006 | programmatic focus | inert | `inactiveInput.focus()` | focus does not move | all, real | TABS-006 an inert panel's control cannot be focused | 1 |
| TABS-006 | panel tab stop | no tabbable child | the selected panel is plain text | `tabindex="0"` on the panel | all, real | TABS-006 a panel with no tabbable child is a tab stop | 1 |
| TABS-006 | panel tab stop | tabbable child | the selected panel has a button, an input, a select, a textarea, a link, a contenteditable (one at a time) | no controller `tabindex` on the panel | all, real | TABS-006 a panel with a tabbable child is not itself a tab stop | 6 |
| TABS-006 | panel tab stop | not tabbable content | only a disabled button, a `tabindex="-1"` element, a hidden input, an element inside `[hidden]` | `tabindex="0"` | all, real | TABS-006 non-tabbable content leaves the panel as the tab stop | 4 |
| TABS-006 | panel tab stop | dynamic | add a button to the selected panel then `refresh()`; remove it | `tabindex` removed then restored | all, real | TABS-006 the panel tab stop follows added and removed controls | 1 |
| TABS-006 | panel tab stop | leaving selection | switch away from a panel that had `tabindex="0"` | the controller's `tabindex` is withdrawn; a host-authored `tabindex` on that panel is restored | all, real | TABS-006 a deselected panel gives its tabindex back | 2 |
| TABS-006 | host `inert` | kept | a host-authored `inert` on the selected panel | still inert after selection and after destroy | all, real | TABS-006 a host-authored inert is never removed | 1 |
| TABS-006 | `aria-labelledby` | host label wins | a panel with its own `aria-label` | `aria-labelledby` not written | all, real | TABS-006 a host-labelled panel keeps its label | 1 |

**TABS-007 Focus recovery when switching from inside a panel**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-007 | host switch | focus in a control of A | `F-rich`; focus the input in panel `a`; host assigns `value: 'b'` | focus is on tab `b` (a `focusout` from the input with a non-null `relatedTarget`, never `body`); panel `a` becomes inert only after | all, real | TABS-007 a host switch moves focus out of the outgoing panel first | 1 |
| TABS-007 | pointer switch | click on tab B | focus in panel `a`; click tab `b` | focus is on tab `b`; no extra focus move | all, real | TABS-007 clicking another tab from inside a panel | 1 |
| TABS-007 | keyboard switch | focus returned and activated | focus in panel `a`; Shift+Tab to the tab; ArrowRight; Enter | normal path; nothing recovers | all, real | TABS-007 keyboard switching needs no recovery | 1 |
| TABS-007 | target disabled | new tab not focusable | host selects a disabled tab `b` | focus goes to the tab stop (selected tab is disabled, so the first eligible tab) | all, real | TABS-007 recovery falls back to the tab stop | 1 |
| TABS-007 | focus elsewhere | not stolen | focus on an outside button; host switches | the outside button keeps focus | all, real | TABS-007 recovery never steals focus from outside | 1 |
| TABS-007 | focus on a tab | not moved | focus on tab `c`; host switches to `b` | tab `c` keeps focus | all, real | TABS-007 a focused tab keeps focus across a switch | 1 |
| TABS-007 | during exit presence | panel still visible | `animation`: hold an animation on panel `a`; switch while focus is inside | focus recovered at commit while panel `a` is still shown (exiting) | all, animation | TABS-007 recovery happens before the exit presence ends | 1 |
| TABS-007 | controlled refusal | no switch | focus in panel `a`; request refused | no recovery, focus stays | all, real | TABS-007 a refused switch moves nothing | 1 |
| TABS-007 | removal of the selected tab | recovery commit | focus in panel `a`; remove tab `a` and panel `a` is kept | focus moves to the new selected tab | all, real | TABS-007 removing the selected tab from under focus | 1 |

**TABS-008 Link tabs**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-008 | plain click | native navigation | `F-links`; click `#pb` tab | one request (reason `pointer`), then one `ui-action` `{key: 'b', href}`; `location.hash` is `#pb`; the controller never prevents default | all, real | TABS-008 a plain click requests once, acts once and navigates | 1 |
| TABS-008 | detail | `ui-action` shape | the same | `element` is the tab, `reason`, four booleans false, `originalEvent.type === 'click'`; dispatched on the tab, bubbles | all, real | TABS-008 ui-action carries the declared detail | 1 |
| TABS-008 | order | request before action | log | `ui-value-request` precedes `ui-action`; change between them for uncontrolled | all, real | TABS-008 request, change, then action | 1 |
| TABS-008 | modified activation | no request | `sim-pointer` click with Ctrl, with Meta, with Shift, with Alt; a host listener on `document` records `defaultPrevented` then cancels the click | no request, one `ui-action` with the modifier true; `defaultPrevented` false when it reached the document | all, sim-pointer | TABS-008 modified clicks act without selecting | 4 |
| TABS-008 | other target | `target="_blank"` | the same listener cancels the click | no request; one `ui-action`; default not prevented by the controller | all, sim-pointer | TABS-008 a blank-target link acts without selecting | 1 |
| TABS-008 | download | `download` attribute | the same | no request; one action | all, sim-pointer | TABS-008 a download link acts without selecting | 1 |
| TABS-008 | Enter | native, once | focus `#pb` tab; Enter | one request, one action, hash navigates, no duplicate | all, real | TABS-008 Enter on a link tab activates once | 1 |
| TABS-008 | Space | P-3 | focus; Space; held Space | one click: one request, one action; the page does not scroll; a held Space once | all, real | TABS-008 Space on a link tab activates once | 2 |
| TABS-008 | selected link | already selected | click the selected link tab | no request; one action; native navigation | all, real | TABS-008 activating the selected link requests nothing | 1 |
| TABS-008 | automatic mode | arrow then Enter | automatic; ArrowRight onto a link tab; then Enter | arrow: one request (`focus`), no action, no navigation; Enter: no request, one action, navigation | all, real | TABS-008 automatic link tabs request on arrows and navigate on Enter | 1 |
| TABS-008 | controlled refusal | navigation continues | controlled, `refuse`; click | request, action, navigation happens; selection unchanged | all, real | TABS-008 refusing selection does not stop navigation | 1 |
| TABS-008 | router takes over | `originalEvent.preventDefault()` in the action listener | a router host: prevent default and assign the value | no navigation; one commit; one change | all, real | TABS-008 a router can cancel the click from ui-action | 1 |
| TABS-008 | disabled link | inert | an `aria-disabled` link tab; click; Enter | click prevented; no request, no action, no navigation; never focused by the pointer | all, real | TABS-008 a disabled link tab does nothing | 2 |
| TABS-008 | roles | semantics | `F-links` | links keep `role="tab"`, `aria-selected`; the list has `role="tablist"`; `href` untouched | all, real | TABS-008 link tabs keep their href and gain tab semantics | 1 |
| TABS-008 | middle button | native | `sim-pointer` `auxclick` (button 1) | no request, no action | all, sim-pointer | TABS-008 a middle click is not handled | 1 |

**TABS-009 Presence: interrupted enter and exit, A-B-A, stale completion**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-009 | exit waits | held animation | hold an animation on panel `a`; select `b` | Beta selected at once; panel `a` still shown, `inert`, `data-ui-transition="exiting"`, not hidden; panel `b` shown | all, animation | TABS-009 an exiting panel stays visible and inert until its animation ends | 1 |
| TABS-009 | exit ends | finish | finish the held animation | panel `a` hidden and inert; no transition attribute | all, animation | TABS-009 finishing the exit hides the panel | 1 |
| TABS-009 | enter | host animation on entry | start an animation on panel `b` in the `ui-value-change` listener | panel `b` has `data-ui-transition="entering"` until the animation finishes, then none | all, animation | TABS-009 an entering panel carries the transition until its animation ends | 1 |
| TABS-009 | immediate selection | not delayed | both held | `aria-selected`, the tab stop and the change event are all in place while both animations are unfinished | all, animation | TABS-009 selection never waits for animation | 1 |
| TABS-009 | A, B, A | rapid | hold on `a`; select `b`; select `a` again | panel `a` shown, un-inert, entering; panel `b` exiting then hidden; `aria-selected` follows each step | all, animation | TABS-009 A to B to A cancels the exit of A | 1 |
| TABS-009 | stale completion | old animation ends after A is back | finish the original animation of `a` after the A-B-A | panel `a` stays shown (the stale completion is ignored) | all, animation | TABS-009 a stale exit completion cannot hide the re-selected panel | 1 |
| TABS-009 | A, B, C, B | chain | hold on every panel; step through | at the end only panel `b` is shown and un-inert; `a` and `c` hidden after their animations finish, in either finishing order | all, animation | TABS-009 an A-B-C-B chain ends with only B shown | 2 |
| TABS-009 | finishing order | exit before enter and after | finish the exit first, then the entry; and the reverse | the same final state | all, animation | TABS-009 enter and exit may finish in either order | 2 |
| TABS-009 | cancelled animation | `cancel()` | cancel the held exit animation | the exit completes | all, animation | TABS-009 a cancelled animation completes the exit | 1 |
| TABS-009 | infinite animation | ignored | an infinite animation on panel `a`; switch | panel `a` hidden at once (next microtask) | all, animation | TABS-009 infinite animations do not hold an exit | 1 |
| TABS-009 | no animation | next microtask | switch with nothing running | end state reached before the next task; panel `a` hidden, panel `b` shown | all, real | TABS-009 without animations the switch completes immediately | 1 |
| TABS-009 | animation on a descendant | subtree | hold on an element inside panel `a` | the exit waits for it | all, animation | TABS-009 the exit waits for animations on descendants | 1 |
| TABS-009 | update during exit | host changes value | exit in progress; `update({value: 'c'})` | panel `c` shown; `a` and `b` follow their own exits | all, animation | TABS-009 a host update during an exit starts a new commit | 1 |
| TABS-009 | removal during exit | late finish | hold on `a`, select `b`, remove the whole element, finish the animation | nothing throws; no mutation on the detached tree | all, animation | TABS-009 a late animation finish after removal changes nothing | 1 |
| TABS-009 | controlled refusal | no phase starts | controlled `refuse`; click `b` with a held animation on `a` | no exiting, no entering, panel `a` unchanged | all, animation | TABS-009 a refused request starts no presence | 1 |
| TABS-009 | initially selected | no enter | attach with a held animation ready on the selected panel | no `entering` on the initially selected panel | all, animation | TABS-009 the initially selected panel does not enter | 1 |

**TABS-010 Selection indicator does not delay or rewrite selection**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-010 | indicator animation | not delayed | `F-indicator`; the host animates the indicator element (600 s); select `b` | `aria-selected`, change, panel switch complete at once; the indicator animation does not hold panel `a` | all, animation | TABS-010 an indicator animation does not delay selection or presence | 1 |
| TABS-010 | no rewrite | animation end | finish the indicator animation | selection unchanged, no event | all, animation | TABS-010 a finished indicator animation changes nothing | 1 |
| TABS-010 | geometry **P-2** | properties follow the selected tab | `F-indicator`; select each tab | the four properties equal the measured box of the selected tab relative to the list (derived from `getBoundingClientRect` in the page) | all, geometry | TABS-010 the indicator properties follow the selected tab | 3 |
| TABS-010 | order **P-2** | after `aria-selected` | a `MutationObserver` log in the same task | `aria-selected` is written before the properties | all, real | TABS-010 the indicator is written after selection | 1 |
| TABS-010 | no selection **P-2** | removed | controlled `value: null` | the four properties are removed | all, real | TABS-010 no selected tab means no indicator properties | 1 |
| TABS-010 | no part **P-2** | nothing written | `F-basic` | no element carries an inline style | all, real | TABS-010 without an indicator part nothing is written | 1 |
| TABS-010 | rapid switching **P-2** | final wins | select `b`, `c`, `a` quickly | the properties equal the last selection's box | all, geometry | TABS-010 rapid switching leaves the last tab's geometry | 1 |

**TABS-011 Lazy versus retained panel presence (host-renderer interface)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-011 | retained | nothing published | `F-basic`; switch tabs | no `ui-view-change`; `viewRevision` 0 | all, real | TABS-011 retained mode publishes no descriptor | 1 |
| TABS-011 | lazy initial | revision 1 | `F-lazy`, only the selected panel present | one `ui-view-change` `reason: 'initial'`, revision 1, descriptor: selected `a` mount, others not | all, host-render | TABS-011 lazy mode publishes the initial descriptor | 1 |
| TABS-011 | lazy switch | mount, exit, unmount | select `b` with `render`; hold an animation on `a` | revision 2 mounts `b` and keeps `a` exiting; after finishing, revision 3 drops `a` (`mount: false`); the host removes it | all, host-render | TABS-011 lazy switching mounts the new panel and unmounts the old one after its exit | 1 |
| TABS-011 | lost state | not retained | type into panel `a`, switch away and back | the input is empty (a new element) | all, host-render | TABS-011 an unmounted panel loses its local state | 1 |
| TABS-011 | preserved state | `forceMountKeys` | `forceMountKeys: ['a']`; type, switch, return | the typed value is preserved; the panel stayed mounted, hidden and inert | all, host-render | TABS-011 a force-mounted panel keeps its local state | 1 |
| TABS-011 | focus recovery | before unmount | focus in the input of panel `a`; switch | focus on the new tab at commit, before the host removes `a` | all, host-render | TABS-011 focus leaves a lazily unmounted panel first | 1 |
| TABS-011 | obsolete acknowledgement | stale | publish revisions 2 and 3; `refresh({viewRevision: 2})` | `acknowledgedRevision` unchanged; the DOM was still reconciled | all, host-render | TABS-011 an obsolete acknowledgement is ignored | 1 |
| TABS-011 | current acknowledgement | accepted | `refresh({viewRevision: 3})` | `acknowledgedRevision` is 3; no event | all, host-render | TABS-011 the current acknowledgement is recorded | 1 |
| TABS-011 | obsolete render | host unmounts on a stale revision | A exits (rev 3 unmounts `a`); the user reselects `a` (rev 4); the host applies rev 3 late | the controller sees `a` missing; the tab keeps `aria-selected` but no `aria-controls`; a later render of rev 4 and its acknowledgement restore the panel | all, host-render | TABS-011 a stale render is tolerated and corrected by the next | 1 |
| TABS-011 | never acknowledged | no hang | the host renders but never calls `refresh` with a revision | everything else works; the DOM is reconciled by the base's batch | all, host-render | TABS-011 Tabs does not wait for acknowledgement | 1 |
| TABS-011 | late panel | enters on arrival | select `b` and render its panel 100 ms later (controlled clock) | tab `b` selected at once; the panel is wired and enters when it appears | all, host-render, clock | TABS-011 a late panel is wired and enters on arrival | 1 |
| TABS-011 | early removal | exit settled | the host removes the exiting panel at once | the exit is recorded as settled; the next descriptor drops it | all, host-render | TABS-011 removing an exiting panel early settles its exit | 1 |
| TABS-011 | mode switch | `update` | `retained` to `selected` and back | descriptor published on the switch to `selected`; none after the switch back; panels left as they are | all, real | TABS-011 switching panelMount publishes or stops publishing | 2 |

**TABS-012 Scripted variants: upgrade, late parts, complete options, synchronous reconciliation**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-012 | property before upgrade | recovered | reserved tag `ui-test-tabs-upgrade`; set `.options = {value: 'b', activation: 'automatic'}` on the unupgraded element; define the subclass | Beta selected; ArrowLeft in automatic mode requests `a`; the own property was removed and the setter used | all, real | TABS-012 options assigned before upgrade are recovered | 1 |
| TABS-012 | late list | waits | `ui-tabs` with children but no `list`; then add the list | `data-ui-ready="false"` with no error, then `"true"` | all, real | TABS-012 a late list part makes the element ready | 1 |
| TABS-012 | late tabs and panels | wired | ready with a bare list; add tabs and panels | tabs wired, first tab selected, no `ui-value-change` (initialisation), `empty` token gone | all, real | TABS-012 tabs added after readiness are wired without announcing | 1 |
| TABS-012 | late panels | after tabs | tabs present, panels added later | tabs selectable meanwhile; relationships appear with the panels | all, real | TABS-012 panels added after tabs are wired | 1 |
| TABS-012 | complete options | omitted revert | `.options = {activation: 'automatic', orientation: 'vertical', disabledKeys: ['b']}`, then `.options = {}` | manual, horizontal, nothing disabled | all, real | TABS-012 a new options snapshot replaces the old one completely | 1 |
| TABS-012 | synchronous reconciliation | in the same task | in one `evaluate`: assign `.options = {value: 'b'}` and read `aria-selected` | already updated | all, real | TABS-012 setting options reconciles synchronously | 1 |
| TABS-012 | synchronous refresh | in the same task | add a tab and call `refresh()`; read its `role` | already `tab` | all, real | TABS-012 refresh reconciles synchronously | 1 |
| TABS-012 | no duplicate requests | updates emit nothing | six option and attribute changes | event log empty | all, real | TABS-012 option changes emit no events | 1 |
| TABS-012 | attributes | each scalar attribute | `orientation`, `activation`, `disabled`, `panel-mount`, `default-value`, `value` set, changed, removed | each update takes effect; removal reverts to the default (not for `value`, 013) | all, real | TABS-012 scalar attributes update their option and revert on removal | 6 |
| TABS-012 | refused update | state unchanged | `.options = {activation: 'x'}` | throws `TypeError` to the setter; `.options` returns the last accepted snapshot | all, real | TABS-012 an invalid options snapshot is refused and leaves state unchanged | 1 |
| TABS-012 | structure failure | reported, retried | duplicate keys at connect; fix | `reportError` once (consumed with `suite.consumeBrowserErrors`), `data-ui-ready="false"`; fixed: `"true"` | all, real | TABS-012 an invalid structure is reported and retried on correction | 1 |
| TABS-012 | direct attachment | every variant | `attachTabs` on `F-direct` for manual, automatic, controlled, vertical; `update`, `refresh`, `destroy` | behaves as the element; `onValueChange` returning false refuses | all, real | TABS-012 direct attachment supports the same variants | 4 |
| TABS-012 | registration | once, conflicts throw | re-import the entry; `register('ui-tabs', Other)` | same class; the conflict throws | all, real | TABS-012 registration is idempotent and a conflict fails clearly | 2 |

**TABS-013 Disconnect, reconnect, duplicate attachment, obsolete handles**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-013 | pending request | removed while pending | controlled `delayed`; click `b`; remove the element; later assign to the old element | no event, no mutation; a replacement with the same ids and keys sees nothing | all, real | TABS-013 a removed element's pending request cannot reach its replacement | 1 |
| TABS-013 | press in progress | removed mid-press | pointer down on a tab, remove, pointer up | no request; no document listener left | all, real | TABS-013 removal during a press leaves nothing behind | 1 |
| TABS-013 | typeahead | buffer timer | type `b`, remove, `suite.advance(2000)` | no timer fires; resources released | all, real, clock | TABS-013 the typeahead timer dies with the element | 1 |
| TABS-013 | reconnect, uncontrolled | value preserved | click `b`; move the element out and back in | Beta still selected; no event; focus not preserved | all, real | TABS-013 reconnect preserves the uncontrolled value | 1 |
| TABS-013 | reconnect, controlled | value from options | controlled `value: 'c'`; out and back | Gamma (from `.options`), nothing preserved | all, real | TABS-013 reconnect uses the controlled value | 1 |
| TABS-013 | reconnect, transients | reset | a pending request, a half-typed buffer, a held press; out and back | none survives; a new attachment: serial and revision restart | all, real | TABS-013 reconnect resets transient state | 1 |
| TABS-013 | reconnect, vanished tab | fallback | select `c`, disconnect, remove tab `c`, reconnect | first eligible tab; no request | all, real | TABS-013 reconnect with the preserved tab gone falls back | 1 |
| TABS-013 | duplicate attachment | rejected | `attachTabs` twice on one root | the second throws `tabs is already attached`; the first still works | all, real | TABS-013 a second attachment of the same root is rejected | 1 |
| TABS-013 | obsolete handle | cannot reach a replacement | attach, `destroy()`, attach again; call the old handle's `update`, `refresh`, `focusKey` | no effect on the new attachment; `focusKey` is `false` | all, real | TABS-013 an obsolete handle cannot mutate its replacement | 1 |
| TABS-013 | destroy | idempotent; restores | attach; destroy twice | the second is silent; every attribute equals its pre-attachment value | all, real | TABS-013 destroy is idempotent and restores owned writes | 1 |
| TABS-013 | list replaced | new attachment | replace the `list` part with a new element | reattached; an uncontrolled selection is re-derived from the default and fallback (documented) | all, real | TABS-013 replacing the list part reattaches | 1 |
| TABS-013 | adoption | another document | move the element into an iframe document | works there; the old document holds no listeners or observers | all, real | TABS-013 adopting into another document releases and reacquires | 1 |
| TABS-013 | removal inside a listener | no throw | remove the element in `ui-value-request` | no error; no further event | all, real | TABS-013 removing the element inside a request listener is safe | 1 |
| TABS-013 | waiting element removed | no leak | an element with no list, removed | no listener, observer or machine remains | all, real | TABS-013 removing an element that never became ready leaves nothing | 1 |

**TABS-014 Isolation: two instances, a nested component, last-owned writes**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-014 | two instances | independent | `F-two`; interact with each | selection, focus, events and ids are independent; counts per instance | all, real | TABS-014 two tab sets do not influence each other | 1 |
| TABS-014 | nested | outer ignores inner parts | `F-nested`; read the outer's tabs and panels | the outer has two tabs and two panels; inner parts are untouched by it | all, real | TABS-014 an outer instance does not own a nested instance's parts | 1 |
| TABS-014 | nested keyboard | separate | arrows in the inner list; arrows in the outer list | each moves only its own focus | all, real | TABS-014 nested keyboard handling is separate | 1 |
| TABS-014 | nested events | bubble with their target | select an inner tab with a listener on the outer element | the outer listener sees one event whose `target` is the inner element; the outer value is unchanged | all, real | TABS-014 a nested instance's events bubble but do not select in the outer | 1 |
| TABS-014 | nested in an inactive panel | inert | switch the outer to `o2` | the inner list and panels are inert (inside an inert panel) and unreachable | all, real | TABS-014 a nested instance inside an inactive panel is inert | 1 |
| TABS-014 | destroy one | other unaffected | destroy the first of two | the second keeps working | all, real | TABS-014 destroying one instance leaves the other working | 1 |
| TABS-014 | last-owned writes | host wins | after attach the host rewrites a tab's `tabindex`, a panel's `hidden` and a tab's `aria-selected`; destroy | the host's values stay; unchanged writes return to their original absence | all, real | TABS-014 destroy restores only what the controller last wrote | 3 |
| TABS-014 | host attributes | untouched | host `class`, `data-*`, `aria-label`, `id` and `type` on every part | present and equal after attach and after destroy | all, real | TABS-014 host-owned attributes are never rewritten | 1 |

**TABS-015 Repeat and reorder on the same page**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-015 | twice | same page | run `S` = [manual keyboard, automatic controlled refusal, lazy switch, link click, disabled skip, removal recovery] twice in sequence on the same page | each run ends at the recorded resource baseline and with identical observations | all, real | TABS-015 the scenario list runs twice with the same observations | 6 |
| TABS-015 | reversed | alternative order | run `S` reversed | the same observations per scenario; baseline after each | all, real | TABS-015 the scenario list runs in reverse order with the same observations | 6 |

**TABS-101 Anatomy, identity and invalid structure**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-101 | minimal | ready | `F-basic` | `data-ui-ready="true"`; roles written | all, real | TABS-101 the minimal markup becomes ready | 1 |
| TABS-101 | zero tabs | valid | a `list` only | ready; root token `empty`; arrow keys do nothing; `value` readout `null` | all, real | TABS-101 an empty tab set is valid | 1 |
| TABS-101 | no list | waits | no `list` part | `data-ui-ready="false"`; no error | all, real | TABS-101 no list part keeps the element unready without an error | 1 |
| TABS-101 | two lists | invalid | two `list` parts | `TabsStructureError` reported; unready | all, real | TABS-101 two list parts are reported | 1 |
| TABS-101 | tab outside the list | invalid | a tab placed after the list | reported | all, real | TABS-101 a tab outside the list is reported | 1 |
| TABS-101 | non-native tab | invalid | a `div` tab, an `<a>` without `href`, an `<input type=button>` | reported each | all, real | TABS-101 a tab that is not a button or a link is reported | 3 |
| TABS-101 | bad keys | invalid | missing key, empty key, duplicate tab keys, duplicate panel keys | `CollectionError` naming the key; reported; unready | all, real | TABS-101 missing, empty and duplicate keys are reported | 4 |
| TABS-101 | key alias | `data-ui-value` | legacy markup; and both attributes present with different values | the alias works; `data-ui-key` wins | all, real | TABS-101 data-ui-value is accepted as an alias of data-ui-key | 2 |
| TABS-101 | correction | retried | fix each of the above while unready | becomes ready | all, real | TABS-101 corrected markup becomes ready | 1 |
| TABS-101 | dynamic invalidity | last snapshot kept | add a duplicate key to a ready element; then fix | one error report; selection, focus and tab stop unchanged; recovery on the fix; `data-ui-ready` stays `true` | all, real | TABS-101 dynamic invalid input keeps the last valid snapshot | 1 |
| TABS-101 | direct throw | no lifetime left | `attachTabs` on invalid markup | throws; `data-ui-root` absent; a corrected attach works | all, real | TABS-101 a failed direct attach leaves no lifetime behind | 1 |
| TABS-101 | `panels` part | ignored | wrap the panels in `data-ui-part="panels"` | no attribute written on it | all, real | TABS-101 the panels part receives no writes | 1 |
| TABS-101 | no stylesheet | boundary | any fixture | no `style` attribute anywhere (without P-2) | all, real | TABS-101 the controller writes no inline style | 1 |

**TABS-102 Roles, relationships and projections**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-102 | roles | accessible tree | `F-basic`; `getByRole` | `tablist` named "Settings"; three `tab`s, Alpha `selected`; exactly one `tabpanel` (inactive ones are hidden) named "Alpha" | all, real | TABS-102 roles and names are exposed | 1 |
| TABS-102 | aria-selected | exactly one true | every state of the matrix's selection changes | at most one `aria-selected="true"`; `"false"` on the rest, also with nothing selected | all, real | TABS-102 aria-selected is true on at most one tab | 1 |
| TABS-102 | orientation outputs | both values | orientation each way; update | `aria-orientation` on the list, `data-ui-orientation` on root and list, legacy `data-orientation` on the root | all, real | TABS-102 orientation projections follow the option | 2 |
| TABS-102 | root tokens | disabled, empty | `disabled`; zero tabs; both | tokens in canonical order | all, real | TABS-102 root tokens | 2 |
| TABS-102 | tab tokens | selected, disabled, pressed | a selected disabled tab; a pressed tab | tokens in canonical order (`selected disabled`, `pressed`) | all, real | TABS-102 tab tokens | 1 |
| TABS-102 | legacy `data-active` | on the selected tab only | switch tabs | follows `aria-selected` | all, real | TABS-102 data-active follows the selected tab | 1 |
| TABS-102 | legacy `data-label` | normalised text | a tab with `"  Al\n  pha "`; empty text; text changed then `refresh()` | `"Al pha"`; attribute removed when empty; updated | all, real | TABS-102 data-label carries the normalised text | 3 |
| TABS-102 | `aria-controls` on all | SD-3 | `F-basic` | every tab with a panel has `aria-controls` | all, real | TABS-102 every tab with a panel has aria-controls | 1 |
| TABS-102 | host role | overwritten and restored | a host `role="presentation"` on the list; attach; destroy | `tablist` while attached; restored after | all, real | TABS-102 a host role is overwritten and restored | 1 |
| TABS-102 | host names kept | untouched | `aria-label`, `aria-labelledby`, `aria-describedby` on list, tab and panel | never changed | all, real | TABS-102 accessible names and descriptions are host-owned | 1 |
| TABS-102 | idempotent projection | no needless writes | `refresh()` with no change under a `MutationObserver` on the root | zero mutation records | all, real | TABS-102 an unchanged refresh writes nothing | 1 |
| TABS-102 | readiness | lifecycle | connect, ready, disconnect, reconnect | `data-ui-ready` goes `false`, `true` and back | all, real | TABS-102 readiness follows the lifecycle | 1 |
| TABS-102 | no injected nodes | body untouched | any interaction | `document.body` children unchanged (harness baseline) | all, real | TABS-102 nothing is injected into the document | 1 |

**TABS-103 Pointer, touch and press**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-103 | click | selects | manual; click Beta (`pointerPress`) | one request `reason: 'pointer'`; commit; one change | all, real | TABS-103 a click requests and commits once | 1 |
| TABS-103 | press token | pressed while down | `pointerPress(..., {release: false})`; then release | `data-ui-state` has `pressed` while down, gone after | all, real | TABS-103 the pressed token lasts for the press | 1 |
| TABS-103 | selection on click | not on press down | pointer down only | no request yet; after the release, one | all, real | TABS-103 selection happens on press up, not on press down | 1 |
| TABS-103 | drag off | cancelled | press Beta, move off, release | token removed; no request | all, real | TABS-103 releasing off the tab requests nothing | 1 |
| TABS-103 | cancel | pointer cancel | `sim-pointer` `pointercancel` after a press | token removed; no request | all, sim-pointer | TABS-103 a cancelled pointer requests nothing | 1 |
| TABS-103 | touch | tap | `touchscreen.tap` (twin: `sim-pointer` where unavailable) | one request, reason `touch` | all, real or sim-pointer | TABS-103 a touch tap requests with reason touch | 1 |
| TABS-103 | pen | tap | `sim-pointer` pen click | reason `pen` | all, sim-pointer | TABS-103 a pen press requests with reason pen | 1 |
| TABS-103 | virtual | no pointer type | `tab.click()` | reason `virtual` | all, real | TABS-103 a script or assistive-technology click has reason virtual | 1 |
| TABS-103 | secondary button | ignored | `sim-pointer` button 2 down and up, and `contextmenu` | no request; token not set | all, sim-pointer | TABS-103 a secondary button does nothing | 1 |
| TABS-103 | disabled tab | suppressed | click an `aria-disabled` tab | no request, no focus move, `mousedown` default prevented | all, real | TABS-103 a disabled tab ignores the pointer | 1 |
| TABS-103 | focus | click focuses | click Beta | `document.activeElement` is the tab; it is the tab stop (WebKit focuses because the tab has a `tabindex`, D-043) | all, real | TABS-103 a click focuses the tab | 1 |
| TABS-103 | selected tab | no request | click the selected tab | none | all, real | TABS-103 clicking the selected tab requests nothing | 1 |
| TABS-103 | repeated gesture | each is a request | controlled `refuse`; click Beta twice | two requests; controlled `accept` on the first: one request | all, real | TABS-103 each eligible gesture emits one request | 2 |
| TABS-103 | nested target | click on a child | a tab containing `<span>` text; click the span | request for that tab | all, real | TABS-103 a click on tab content activates the tab | 1 |

**TABS-104 Typeahead**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-104 | one character | focus moves | tabs Alpha, Bravo, Basil, Delta; manual; focus Alpha; type `b` | focus on Bravo; selection unchanged | all, real | TABS-104 typing moves focus to the next matching tab | 1 |
| TABS-104 | repeated character | cycles | `b`, `b`, `b` | Bravo, Basil, Bravo | all, real | TABS-104 a repeated character cycles through matches | 1 |
| TABS-104 | multi character | buffer | `b`, `a`, `s` | Basil; after `suite.advance(1000)` the buffer resets and `d` goes to Delta | all, real, clock | TABS-104 the buffer grows and resets after a second | 1 |
| TABS-104 | disabled, wrap | skipped | Basil disabled; from Delta type `b` | Bravo (wraps; Basil skipped) | all, real | TABS-104 typeahead wraps and skips disabled tabs | 1 |
| TABS-104 | case and accent | locale | `lang="fr"`, tabs "Été", "Zoo"; type `e`, `E` | both match "Été" | all, real | TABS-104 matching ignores case and accents | 2 |
| TABS-104 | Space | extends the buffer | type `b`, then Space within the second | Space joins the search and does not activate; after the buffer resets Space activates | all, real, clock | TABS-104 Space continues a search and otherwise activates | 2 |
| TABS-104 | not typeahead | modifiers, composition | Ctrl+`b`, Meta+`b`, `sim-ime` `b` | no movement | all, real or sim-ime | TABS-104 modified or composing keys are not typeahead | 3 |
| TABS-104 | no match | cleared | type `q` | no movement; the next `b` starts a new buffer | all, real | TABS-104 no match clears the buffer | 1 |
| TABS-104 | `data-ui-text` | overrides | a tab with text "Alpha" and `data-ui-text="zeta"`; type `z` | focus on it | all, real | TABS-104 data-ui-text overrides the label | 1 |

**TABS-105 Disabled tabs and the disabled signals**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-105 | `disabledKeys` | option | `disabledKeys: ['b']` | Beta `aria-disabled="true"`, token `disabled`, `tabindex="-1"`; skipped; click suppressed | all, real | TABS-105 disabledKeys disables tabs | 1 |
| TABS-105 | group `disabled` | option and attribute | `disabled` on the element, then the option | every tab disabled; root token `disabled`; selection kept and shown; no tab stop; arrows and clicks do nothing; the tab's `aria-selected` is still true | all, real | TABS-105 a disabled tab list keeps its selection but ignores input | 2 |
| TABS-105 | group re-enabled | own writes removed | remove `disabled` | the controller's `aria-disabled` removed; a host `aria-disabled` kept | all, real | TABS-105 re-enabling removes only the controller's aria-disabled | 1 |
| TABS-105 | native disabled | host-owned | `<button disabled>` tab | never overwritten; skipped; not focusable | all, real | TABS-105 a native disabled tab is respected | 1 |
| TABS-105 | host `aria-disabled` | loop broken | host `aria-disabled="true"`; `refresh()`; then host removes it | stays disabled across refresh; enabled after removal | all, real | TABS-105 a host aria-disabled is not mistaken for the controller's | 2 |
| TABS-105 | `data-ui-disabled` | presence | `data-ui-disabled`, `data-ui-disabled="false"` | both disabled (presence) | all, real | TABS-105 data-ui-disabled is a presence signal | 2 |
| TABS-105 | gated legacy | owns native `disabled` | `disabled data-ui-gated data-ui-disabled="false"`, then `"true"`, then absent | native `disabled` removed, set, and set again as the signal says | all, real | TABS-105 a gated tab follows data-ui-disabled | 3 |
| TABS-105 | fieldset | native | tabs inside `<fieldset disabled>` | tabs are `:disabled`; treated as host-disabled; selection shown | all, real | TABS-105 a disabled fieldset disables the tabs | 1 |
| TABS-105 | selected becomes disabled | stays selected | disable the selected tab | still selected (`aria-selected`, panel); the tab stop moves | all, real | TABS-105 a selected tab that becomes disabled stays selected | 1 |
| TABS-105 | focused becomes disabled | focus moves | disable the focused tab while focus is on it | focus moves to the next eligible tab; if focus was elsewhere only the tab stop moves | all, real | TABS-105 a focused tab that becomes disabled hands focus on | 2 |
| TABS-105 | unknown keys | ignored | `disabledKeys: ['zzz']` | no effect | all, real | TABS-105 unknown disabled keys are ignored | 1 |
| TABS-105 | no press token | disabled | press a disabled tab | no `pressed` | all, real | TABS-105 a disabled tab is never pressed | 1 |

**TABS-106 Focus model**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-106 | one tab stop | invariant | sampled across the other rows | at most one `tabindex="0"` and it is on an eligible tab | all, real | TABS-106 there is at most one tab stop | 1 |
| TABS-106 | preference order | focused, selected, first | focus Gamma, then Tab out; select with the host; all disabled | tab stop: Gamma; (idle) selected; first eligible; none | all, real | TABS-106 the tab stop prefers focused, then selected, then first eligible | 3 |
| TABS-106 | selection change while idle | stop follows | host selects `c` while focus is outside | the tab stop moves to `c` | all, real | TABS-106 a selection change moves the idle tab stop | 1 |
| TABS-106 | selection change while focused | stop stays | host selects `c` while focus is on `a` | the tab stop is still `a` | all, real | TABS-106 a selection change does not move focus | 1 |
| TABS-106 | focused tab removed | next survivor | focus Beta (middle), last, and only; remove it | focus on Gamma; on the previous tab; with none left focus is not forced | all, real | TABS-106 removing the focused tab hands focus to a neighbour | 3 |
| TABS-106 | focus elsewhere | not stolen | focus outside; remove the tab stop | only the tab stop moves | all, real | TABS-106 removal never steals focus from outside | 1 |
| TABS-106 | `focusKey` | command | `focusKey('c')`, a disabled key, an unknown key, `null` | `true` and focus; `false`; `false`; focus on the tab stop; selection never changes (also in automatic mode) | all, real | TABS-106 focusKey focuses without selecting | 4 |
| TABS-106 | programmatic focus on a disabled tab | ignored | focus an `aria-disabled` tab with `.focus()` | the tab stop is unchanged; ArrowRight moves from that position | all, real | TABS-106 focusing a disabled tab does not make it the tab stop | 1 |
| TABS-106 | into and out of the panel | sequential | Tab from the selected tab; Shift+Tab back | enters the panel (its stop or first control); returns to the tab stop | all, real | TABS-106 Tab moves from the tab into the panel and back | 1 |
| TABS-106 | all tabs disabled | the panel is the stop | all disabled, selected panel plain | no `tabindex="0"` on a tab; the panel has it | all, real | TABS-106 with no eligible tab the panel is the entry point | 1 |
| TABS-106 | `update()` | focus kept | `update` with new options while focused | focus and focused key unchanged | all, real | TABS-106 update keeps focus | 1 |

**TABS-107 Dynamic collections and recovery**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-107 | add | start, middle, end | add a tab and panel at each place | wired; selection and focus unchanged; arrows follow the new order | all, real | TABS-107 added tabs are wired in place | 3 |
| TABS-107 | remove unselected | unchanged | remove an unselected tab and its panel | selection unchanged; no event | all, real | TABS-107 removing an unselected tab changes nothing else | 1 |
| TABS-107 | remove selected, uncontrolled | recovery | remove the selected tab | the first eligible tab selected; one `ui-value-change` with reason `recovery`; no request; its panel shown | all, real | TABS-107 removing the selected tab recovers to the fallback | 1 |
| TABS-107 | remove selected, controlled | nothing | the same, controlled | nothing selected; no event; the host then assigns a value | all, real | TABS-107 removing the controlled selected tab leaves nothing selected | 1 |
| TABS-107 | recovery honours disabled | fallback | the first tab disabled | fallback is the first eligible | all, real | TABS-107 recovery skips disabled tabs | 1 |
| TABS-107 | empty and back | desired kept | remove every tab; add one with the old key | value `null` while empty; the old key reselected with a recovery change | all, real | TABS-107 emptying and refilling the tab set | 1 |
| TABS-107 | refill with other keys | fallback | empty then add new keys | first eligible selected, recovery change | all, real | TABS-107 refilling with different keys selects the first tab | 1 |
| TABS-107 | late first collection | no event | tabs arrive after readiness | selected, no `ui-value-change` | all, real | TABS-107 the first collection announces nothing | 1 |
| TABS-107 | toggled disabled | dynamic | the host sets and clears `data-ui-disabled` and `aria-disabled` | projections follow | all, real | TABS-107 host disabled changes are reconciled | 2 |
| TABS-107 | text change | label and typeahead | change a tab's text | `data-label` and typeahead follow after `refresh()` | all, real | TABS-107 text changes are reconciled | 1 |
| TABS-107 | burst | one reconcile | remove and add several tabs in one task | one recovery change at most; final state coherent | all, real | TABS-107 a burst of mutations is reconciled once | 1 |
| TABS-107 | reorder | focus kept | move the focused tab | still focused; order follows the DOM | all, real | TABS-107 reordering keeps focus and selection | 1 |
| TABS-107 | many tabs | boundary | fifty tabs; End; Home | last, first | all, real | TABS-107 fifty tabs navigate end to end | 1 |
| TABS-107 | idempotent refresh | repeated | `refresh()` three times | no event, no write after the first | all, real | TABS-107 refresh is idempotent | 1 |

**TABS-108 Panel presence basics**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-108 | initial projection | no flash | mount `F-basic` | right after mount (same task) inactive panels are hidden and inert, the selected panel is shown, no `data-ui-transition` anywhere | all, real | TABS-108 initial panels are projected without a transition | 1 |
| TABS-108 | attribute vocabulary | only two values | switch with held animations | `data-ui-transition` is only ever `entering`, `exiting` or absent | all, animation | TABS-108 the transition attribute has two values | 1 |
| TABS-108 | host `hidden` on the selected panel | removed | a host-authored `hidden` on the selected panel | removed while selected; restored on destroy | all, real | TABS-108 the controller owns hidden on panels | 1 |
| TABS-108 | panel replaced | new element | replace panel `b`'s element with a new one of the same key | the new element is projected; the old one's writes restored | all, real | TABS-108 a replaced panel element is re-projected | 1 |
| TABS-108 | destroy | restored | destroy during an exit | transition attribute removed; `hidden`, `inert` back to their original state | all, animation | TABS-108 destroy during a transition restores the panel | 1 |
| TABS-108 | removal during entering | cancelled | remove a panel that is entering, finish the animation | no mutation; the panel owner is `unmounted` | all, animation | TABS-108 removing an entering panel cancels its wait | 1 |

**TABS-109 Lazy panel descriptor protocol**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-109 | descriptor shape | exact | `F-lazy` initial and after a switch | `{selectedKey, panels: [{key, mount, phase}]}` with one entry per tab in order; `phase` in `selected`, `exiting`, `inactive` | all, host-render | TABS-109 the descriptor has the declared shape | 1 |
| TABS-109 | revisions | monotonic | several changes | revisions 1, 2, 3 without gaps; an unchanged descriptor publishes nothing | all, host-render | TABS-109 revisions increase and duplicates are suppressed | 1 |
| TABS-109 | reasons | each | initial, selection, options (`forceMountKeys`), collection (tab added), presence | each reason appears once for its cause | all, host-render | TABS-109 each descriptor carries its reason | 5 |
| TABS-109 | order | after the change | a switch | `ui-value-change` precedes `ui-view-change` | all, host-render | TABS-109 the descriptor follows the change event | 1 |
| TABS-109 | static host | ignores the descriptor | `panel-mount="selected"` with all panels present | extra panels are hidden and inert; none removed | all, real | TABS-109 a host that keeps panels mounted is tolerated | 1 |
| TABS-109 | tab without panel | selected | select a tab whose panel the host has not rendered | `aria-selected`, no `aria-controls`; no error; after rendering, wired | all, host-render | TABS-109 a selected tab without a panel is valid | 1 |
| TABS-109 | `forceMountKeys` update | republished | change the set by `update` | a new revision with `reason: 'options'`; mounted flags change | all, host-render | TABS-109 forceMountKeys changes republish | 1 |
| TABS-109 | acknowledgement validation | malformed | `refresh({})`, `refresh({viewRevision: 'x'})`, `refresh({viewRevision: 1.5})`, `refresh(3)` | `TypeError` each; nothing else changes | all, real | TABS-109 a malformed acknowledgement is refused | 4 |
| TABS-109 | unknown revision | ignored | `refresh({viewRevision: 99})` | ignored for acknowledgement; DOM reconciled | all, host-render | TABS-109 an unknown revision is not acknowledged | 1 |
| TABS-109 | plain refresh | does not acknowledge | `refresh()` | `acknowledgedRevision` unchanged | all, host-render | TABS-109 a plain refresh does not acknowledge | 1 |
| TABS-109 | reconnect | restarts | disconnect and reconnect | revision restarts at 1 with reason `initial` | all, host-render | TABS-109 a reconnect restarts the revision | 1 |
| TABS-109 | controlled refusal | nothing published | `refuse` a request | no descriptor change | all, host-render | TABS-109 a refused request publishes nothing | 1 |
| TABS-109 | retained | none | `panelMount: 'retained'` | no `ui-view-change` ever, `viewRevision` 0 | all, real | TABS-109 retained mode publishes nothing | 1 |

**TABS-110 Indicator geometry (P-2)**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-110 | horizontal | measured | `F-indicator`; each tab selected | the properties equal the measured box (left from the list's left edge, width, height) | all, geometry | TABS-110 horizontal geometry follows the selected tab | 3 |
| TABS-110 | vertical | measured | `F-vertical` with the indicator | top increases with the tab; left near 0 | all, geometry | TABS-110 vertical geometry follows the selected tab | 3 |
| TABS-110 | RTL | physical | `dir="rtl"` | left, width equal the measured physical box | all, geometry | TABS-110 right-to-left geometry is physical | 1 |
| TABS-110 | resize | observer | change a tab's text so its width changes | the properties update after the `ResizeObserver` report (web-first assertion) | all, geometry | TABS-110 a size change re-measures the indicator | 1 |
| TABS-110 | collection change | re-measured | add a tab before the selected tab | the selected tab's left changes; the property follows | all, geometry | TABS-110 a collection change re-measures the indicator | 1 |
| TABS-110 | part added and removed | dynamic | add the indicator part later; remove it | properties appear; on removal nothing remains on the old element | all, real | TABS-110 the indicator part can come and go | 1 |
| TABS-110 | host property | preserved | a host-authored `--ui-tabs-indicator-left` before attach | restored on destroy | all, real | TABS-110 a host-authored property is restored | 1 |
| TABS-110 | two parts | invalid | two indicator parts | reported | all, real | TABS-110 two indicator parts are reported | 1 |
| TABS-110 | destroy | cleaned | destroy | properties removed; observer released | all, real | TABS-110 destroy removes the properties and the observer | 1 |

**TABS-111 Options, attributes and update semantics**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-111 | invalid enums | each | `activation`, `orientation`, `panelMount` with `'x'` (direct and element) | `TypeError`; state unchanged | all, real | TABS-111 invalid enum options throw | 3 |
| TABS-111 | invalid types | each | `disabledKeys: 3`, `forceMountKeys: [{}]`, `value: {}`, `defaultValue: true` | `TypeError`; state unchanged | all, unit | TABS-111 invalid option types throw | 4 |
| TABS-111 | control mode switch | both ways | controlled then `update({})`; uncontrolled then `update({value: 'a'})` | `TypeError`; unchanged | all, real | TABS-111 the control mode cannot change | 2 |
| TABS-111 | complete snapshot | revert | `update({activation: 'automatic'})` then `update({})` | manual again | all, real | TABS-111 update replaces the whole snapshot | 1 |
| TABS-111 | no events from update | silent | update every field | no `ui-*` event | all, real | TABS-111 update emits no event | 1 |
| TABS-111 | iterables read once | snapshot | `disabledKeys` as a `Set` mutated after assignment | no effect until the next update | all, real | TABS-111 iterable options are read at update time | 1 |
| TABS-111 | invalid attribute | ignored | `activation="x"` | default applies | all, real | TABS-111 an invalid enum attribute is ignored | 1 |
| TABS-111 | boolean attribute | presence | `disabled="false"` | disabled | all, real | TABS-111 boolean attributes use presence | 1 |
| TABS-111 | refused attribute | previous snapshot | remove the `value` attribute of a controlled element | the error reaches the caller; the snapshot stays | all, real | TABS-111 removing the controlled value attribute is refused | 1 |
| TABS-111 | callbacks on the element | replaced | put `onValueChange` in `.options` of the element | never called; the DOM events fire | all, real | TABS-111 the element replaces callback options with events | 1 |

**TABS-112 Events**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-112 | uncontrolled gesture | counts and order | click, uncontrolled | one request, one change, in that order, identical `value` | all, real | TABS-112 an uncontrolled gesture emits a request then a change | 1 |
| TABS-112 | controlled gesture | request only | controlled, `refuse` | one request, no change | all, real | TABS-112 a refused controlled gesture emits only a request | 1 |
| TABS-112 | shape | flags and targets | each event once | all bubble and are composed; only `ui-value-request` is cancelable; request and change target the root, `ui-action` the tab, `ui-view-change` the root | all, real | TABS-112 events have the declared shape | 4 |
| TABS-112 | detail types | strings | request `value` is a string for number keys; `reason` is one of the six | as declared | all, real | TABS-112 request details have the declared types | 1 |
| TABS-112 | projection before event | DOM first | read `aria-selected` inside `ui-value-change` | already new | all, real | TABS-112 the DOM is projected before the change event | 1 |
| TABS-112 | silent paths | none emitted | `update`, `refresh`, attribute changes, reconnect, first attach | no `ui-*` event | all, real | TABS-112 no event outside a gesture or a recovery | 1 |
| TABS-112 | throwing listener | reported | a listener throws | the error is reported (`consumeBrowserErrors`); the commit and later effects complete | all, real | TABS-112 a throwing listener does not break the commit | 1 |
| TABS-112 | re-entrant update | queued | `update({value: 'c'})` inside `ui-value-change` | final state is `c`; no half-committed read | all, real | TABS-112 a re-entrant update is queued | 1 |
| TABS-112 | destroy in a listener | safe | `destroy()` inside `ui-value-request` | no throw; no later event | all, real | TABS-112 destroying inside a listener is safe | 1 |
| TABS-112 | cancelable only the request | `preventDefault` on others | cancel `ui-value-change` | no effect | all, real | TABS-112 cancelling a notification has no effect | 1 |
| TABS-112 | only registered names | vocabulary | capture listeners for every registered `ui-*` name during a full interaction | only the four names appear | all, real | TABS-112 only the four declared events are dispatched | 1 |

**TABS-113 Forms and native content**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-113 | tabs in a form | no submit | `F-form`; click tabs, press Enter and Space on tabs | the form is not submitted and not validated | all, real | TABS-113 activating tabs in a form does not submit it | 1 |
| TABS-113 | reset | selection kept | select `b`; reset the form | Beta still selected | all, real | TABS-113 form reset does not change the selected tab | 1 |
| TABS-113 | required hidden control | documented recipe | a `required` empty input in an inactive panel; `requestSubmit()` with an `invalid` listener that selects its tab | the panel is revealed before the browser focuses the control; the submit is blocked (invalid) | all, real | TABS-113 an invalid hidden control can be revealed from an invalid handler | 1 |
| TABS-113 | external form association | `form` attribute | an input in a panel with `form="f"` outside | present in `FormData` | all, real | TABS-113 controls associated by form attribute are submitted | 1 |
| TABS-113 | lazy panel | absent | `F-lazy` in a form; an unmounted panel's field | not in `FormData`; a force-mounted one is | all, host-render | TABS-113 an unmounted lazy panel submits nothing | 2 |
| TABS-113 | no hidden input | none written | any state | no `input[type=hidden]` or `ElementInternals` added by Tabs | all, real | TABS-113 Tabs adds no form participation | 1 |

**TABS-114 Legacy compatibility**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-114 | legacy markup | unchanged | `F-legacy`; click, arrow, Enter | works; the gated disabled tab is skipped; `data-active`, `data-label`, `data-orientation` present | all, real | TABS-114 the old markup keeps working | 1 |
| TABS-114 | old reasons | gone | every gesture | no `reason` equals `activate` or `navigate` | all, real | TABS-114 the old request reasons are no longer emitted | 1 |
| TABS-114 | removed methods | absent | `typeof element.show`, `typeof element.hide` | `undefined` | all, real | TABS-114 show and hide are removed | 1 |
| TABS-114 | legacy attributes | not observed | set `input-value` and `default-open` | no effect, no error | all, real | TABS-114 the unused attributes are ignored | 1 |
| TABS-114 | `getState` | kept | `attachTabs(...).getState()` | `{value}` | all, real | TABS-114 getState still reports the value | 1 |
| TABS-114 | relaxed structure | no longer an error | a tab with no panel; a panel with no id | accepted; generated id | all, real | TABS-114 a missing panel or id is no longer an error | 2 |
| TABS-114 | React adapter | compiles | `npx tsc -p tsconfig.json --noEmit`; `TabsProps` of the adapter has no key beyond `value`, `defaultValue`, `activation`, `orientation`, `onValueChange`, `label`, `items` | exit 0 | static | TABS-114 the React adapter compiles with a narrowed props type | 1 |

**TABS-115 Readouts, commands and destroyed handles**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-115 | `value` and `focusedKey` | readouts | follow a session | each equals the DOM's selected and tab-stop keys | all, real | TABS-115 readouts match the DOM | 1 |
| TABS-115 | element proxies | same values | the element's `value`, `focusKey`, `refresh` | equal the handle's | all, real | TABS-115 the element proxies the handle | 1 |
| TABS-115 | destroyed handle | inert | after `destroy()`: `update`, `refresh`, `focusKey`, readouts | no effect; `focusKey` false; readouts keep their last value | all, real | TABS-115 a destroyed handle is inert | 1 |
| TABS-115 | `viewRevision` | readout | lazy session | tracks 3.5 | all, host-render | TABS-115 view revisions are readable | 1 |

**TABS-116 Generated sequences and a small Cartesian product**

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects / evidence | Case title | n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TABS-116 | activation by control by orientation by direction | three-way interaction | `activation` x controlled x orientation x direction (16 combinations): the next-key press, then Enter on the tab that has focus | manual: no request on the key, one on Enter; automatic: one request on the key, none on Enter; controlled: no commit until accepted; target follows the mapping of 6.3 | all, real | TABS-116 activation, control, orientation and direction combine as specified | 16 |
| TABS-116 | seeded sequences | invariants | eight seeds, forty operations each (key navigation, Enter, click, host `update`, add, remove, disable, toggle activation, switch orientation); the seeds and the bound are recorded in the report | after every operation: at most one `aria-selected="true"`, at most one `tabindex="0"`, every `aria-controls` target exists, at most one non-exiting visible panel and it belongs to the selected tab; no uncaught error; resources released at the end | all, real | TABS-116 seeded operation sequences keep the invariants | 8 |

### 11.3 Simulation boundaries

These are the places where the automated evidence is a simulation, so the report must say so:

- `sim-pointer`: pen presses, secondary and middle buttons, cancelled pointers, link clicks carrying modifier keys (an untrusted `click` still runs the anchor's activation behaviour, so the case installs a `document` listener that records `defaultPrevented` and then cancels the click to keep the page where it is), and touch taps in an engine that cannot run `touchscreen.tap`. Real handlers run; the events are untrusted and no physical device exists.
- `sim-ime`: composition guards use constructed `KeyboardEvent`s; no operating-system IME is involved.
- `animation`: the cases start and finish real Web Animations themselves. They prove that Tabs follows the browser's animation list; they do not prove that any host CSS produces animations.
- `host-render`: a spec-defined function implements the lazy renderer. It proves the Tabs half of the interface, not a framework renderer.
- Virtual clicks: `element.click()` from page code (`detail === 0`, no pointer type), which is how browse-mode assistive-technology activation reaches the page. It is not an assistive-technology test.
- Geometry cases measure the real unstyled layout and derive expectations from it (`geometry`); each fixture asserts its own layout guard.

### 11.4 Named evidence gaps

| ID | Gap | What it would need |
| --- | --- | --- |
| G-1 | The preserved selected-width behaviour (the `::after { content: attr(data-label) }` rule that stops neighbouring tabs moving when a tab becomes bold). TABS-102 and TABS-114 prove the attribute only | The product stylesheet loaded in the suite, which the unstyled boundary forbids; or a visual regression phase |
| G-2 | A tab list that scrolls: the `scrollLeft` term of the indicator geometry and scrolling a focused tab into view | An authored `overflow` container |
| G-3 | Physical touch, real IME composition, assistive-technology announcements and browse-mode activation | Manual validation with named tools and devices |
| G-4 | CSS-driven presence (keyframes and transitions keyed on `data-ui-transition`) and `prefers-reduced-motion` handling | Author CSS, which the unstyled boundary forbids. The controller reads the browser's animation list, so the animation cases are real for what Tabs does |
| G-5 | New-tab and download behaviour of modified link clicks in each engine (TABS-008) | The assertions use the click's modifiers and `defaultPrevented`, not the opened tab |
| G-6 | Touch availability in Firefox under Playwright (TABS-103) | Established by the first-hour spike; a `sim-pointer` twin runs where it is missing |
| G-7 | A host changing a descendant's `tabindex` alone, without a child-list change, inside the selected panel: the panel's own tab stop is not re-evaluated until `refresh()` (documented limit, 6.7) | None; a named limitation, with a case that proves the `refresh()` path |
| G-8 | Appearance: the indicator's look and animation, panel enter and exit animation, hover and focus rings, the size animation of `TabPanels` | A visual rendering phase |

### 11.5 Transition coverage index and counts

Every row of every machine table in section 8 has at least one case. The index below maps the row groups to cases; the spec's own requirement-to-case table carries the exact titles.

| Machine rows | Cases |
| --- | --- |
| T attach, `UPDATE` (accepted, mode switch, invalid), `ACK`, `REFRESH`, `COLLECTION` (valid, recovery, removal, error, recovered) | 004, 005, 012, 101, 107, 109, 111 |
| T focus rows (`FOCUS_IN`, `FOCUS_OUT`) and `FOCUS_KEY` | 002, 003, 106, 115 |
| T `NAVIGATE`, `TYPE` | 001, 002, 003, 104, 116 |
| T `PRESS`, `ACTIVATE` (every variant), `REQUEST_DONE` (committed, cancelled, waiting, stale) | 001, 002, 008, 103, 112 |
| T `SPACE_DOWN`, `SPACE_UP` | 008 |
| T `SETTLED`, `DESTROY` | 009, 011, 013 |
| P every row (`unmounted`, `hidden`, `entering`, `active`, `exiting`, `stopped`) | 006, 007, 009, 011, 013, 108, 109 |
| I every row | 010, 110 |
| Element lifecycle rows (reused) | 012, 013, 101 |

### 11.6 Counts

Computed from the matrix by a script run at freeze (the table rows and their `n`).

At draft revision 0: **330 rows** and **460 generated cases**. The 15 brief requirements (TABS-001 to TABS-015) account for 231 cases in 176 rows; the 16 requirements resolved here (TABS-101 to TABS-116) account for 229 cases in 154 rows. Each case runs in Chromium, Firefox and WebKit (3 projects), so a full run is 1378 case executions (the static case runs once), none retried. 20 cases in 14 rows depend on P-2 and are removed if it is declined. 1 case is a static check (the React adapter's type-check) and is reported separately from browser evidence. Rows labelled `sim-pointer`, `sim-ime`, `animation` or `host-render` are simulation or host-held evidence (66 cases) and the report lists them separately from `real` rows.

| Requirement | Rows | Cases |
| --- | --- | --- |
| TABS-001 | 9 | 11 |
| TABS-002 | 14 | 15 |
| TABS-003 | 16 | 24 |
| TABS-004 | 16 | 20 |
| TABS-005 | 11 | 11 |
| TABS-006 | 13 | 22 |
| TABS-007 | 9 | 9 |
| TABS-008 | 15 | 20 |
| TABS-009 | 16 | 18 |
| TABS-010 | 7 | 9 |
| TABS-011 | 13 | 14 |
| TABS-012 | 13 | 22 |
| TABS-013 | 14 | 14 |
| TABS-014 | 8 | 10 |
| TABS-015 | 2 | 12 |
| TABS-101 | 13 | 19 |
| TABS-102 | 13 | 17 |
| TABS-103 | 14 | 15 |
| TABS-104 | 9 | 13 |
| TABS-105 | 12 | 18 |
| TABS-106 | 11 | 18 |
| TABS-107 | 14 | 17 |
| TABS-108 | 6 | 6 |
| TABS-109 | 13 | 20 |
| TABS-110 | 9 | 13 |
| TABS-111 | 10 | 16 |
| TABS-112 | 11 | 14 |
| TABS-113 | 6 | 7 |
| TABS-114 | 7 | 8 |
| TABS-115 | 4 | 4 |
| TABS-116 | 2 | 24 |


## 12. Assignment boundary

- **Allowed files** (the assignment's): `packages/design-system/src/behaviours/tabs/` (`index.ts` public entry; further files such as `model.ts` for the pure resolution and policy functions, `machines.ts` for T, P and I, and `panel.ts` for the tabbable test are allowed), `packages/design-system/src/elements/tabs.ts`, `packages/design-system/tests/browser/tabs.spec.js`, `packages/design-system/docs/components/tabs.md`, `packages/design-system/docs/implementation/contracts/tabs.md`, `packages/design-system/docs/implementation/reports/tabs.json`, and `packages/design-system/src/react/tabs.tsx` (bounded compatibility edits only, 13.6).
- **Forbidden shared files**: everything in the assignment's `forbiddenSharedPaths`, in particular `src/internal/*`, `src/elements/base.ts`, `tests/browser/support/*`, `src/index.ts`, `package.json`. Any change to them is returned as an ISSUE (13.1), not made. The Tabs section of `packages/design-system/docs/contracts.md` is outside the allowed paths; T-05 asks the orchestrator to apply the replacement of 13.8.
- **One component browser file**: `tests/browser/tabs.spec.js`. It may import `/build/testing/diagnostics.js` (existing entry) and `./support/input.js`.
- **Behaviour module exports** (public, importable without a DOM): `attachTabs`, `TabsOptions`, `TabsHandle`, `TabsRequest`, `TabsChange`, `TabsActionDetail`, `TabsView`, `TabsViewChange`, `TabsReason`, `TabKey`, `TabsStructureError`, and the pure helpers `resolveSelection`, `fallbackKey`, `hasTabbable`, `describeView` for the `unit` cases.
- **Expected commands** (conventions section 10, port 43243, one Playwright worker):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43243 KEEL_TEST_OUTPUT=test-results/tabs npx playwright test -c playwright.config.js tests/browser/tabs.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43243 KEEL_TEST_OUTPUT=test-results/tabs npx playwright test -c playwright.config.js tests/browser/tabs.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/tabs src/elements/tabs.ts src/react/tabs.tsx tests/browser/tabs.spec.js
```

- **Documentation output**: `docs/components/tabs.md`, a consumer page in the style of `docs/components/drop-zone.md` (markup, options, events, public state, keyboard and screen-reader use, link tabs, lazy panels, the indicator properties, breaking changes from the old controller, limits, evidence), every example coming from a fixture in the spec.
- **Evidence output**: `reports/tabs.json` in the `templates/worker-report.json` shape, with browser projects actually run, the touch spike result, simulation labels, the seeds and bounds of TABS-116 and the gaps of 11.4.
- **Blocked dependencies**: none once the issues of 13.1 are answered. T-01 (key alias in the shared scanner) is the one that changes a shared module; its fallback is a local scan.

## 13. Differences, proposals, issues, breaking changes and approval

### 13.1 Issues that need an orchestrator decision (contract issues)

Each issue gives the exact proposed interface, the fallback the worker will implement if it is declined, and the requirement IDs affected.

**T-01 Key alias in `scanCollection` (K08).** The conventions accept `data-ui-value` as an alias of `data-ui-key` for tabs, combobox options and tree items, but `scanCollection` reads only `data-ui-key`. Proposed addition (no change to existing callers):

```ts
export interface ScanOptions {
  readonly isDisabled?: (element: HTMLElement) => boolean;
  /** Attributes that carry the key, in priority order. Default ['data-ui-key']. The first non-empty one wins. */
  readonly keyAttributes?: readonly string[];
}
```

Tabs would call `scanCollection(root, '[data-ui-part="tab"]', undefined, { isDisabled, keyAttributes: ['data-ui-key', 'data-ui-value'] })` and the same for panels. **Fallback if declined:** a private scan in `behaviours/tabs/model.ts` duplicating its duplicate and missing key checks (a fork the conventions discourage). Affects TABS-101, 114.

**T-02 Request reasons (breaking).** The old controller emitted `reason: 'activate' | 'navigate'`. This contract adopts the collection vocabulary of decision D-046 (`pointer`, `touch`, `pen`, `keyboard`, `virtual`, `focus`), where `focus` is automatic activation. **Alternative:** keep the old two values and add the input kind in a second field. **Recommendation:** adopt D-046; hosts that read `reason` change in one place. **Fallback if declined:** map input kinds to `activate` and automatic activation to `navigate` and add `pointerType`. Affects TABS-001, 002, 103, 112, 114.

**T-03 Recovery commits emit `ui-value-change`.** When an uncontrolled selected tab disappears, the controller commits the fallback itself. This contract emits `ui-value-change` with `reason: 'recovery'` (an addition to the reasons of D-046) so an uncontrolled host can follow it. The shared rule "committed-change notifications only after a real accepted change, never for `update()`" is read as allowing this, because a recovery is a real change that the controller made. **Fallback if declined:** silence; hosts read the `value` readout. Affects TABS-107, 013, 012.

**T-04 What a view acknowledgement does.** `refresh({viewRevision})` is recorded and readable (`acknowledgedRevision`), and an obsolete one is ignored, but Tabs never waits for it. The reason: every fact Tabs needs (is the panel there, did it leave) is available from the DOM, so waiting would add a way to hang without adding a guarantee. **Alternative:** hold the old panel's `mount: true` until the new panel's revision is acknowledged (a cross-fade guarantee). That makes acknowledgement behavioural and adds a timeout question. **Recommendation:** keep as written. Affects TABS-011, 109.

**T-05 Where the contract text of `docs/contracts.md` is edited.** The Tabs section of `packages/design-system/docs/contracts.md` (and the `ui-tabs` mentions of its general sections) must change because options, parts, events and owned attributes change. The assignment's allowed paths do not include it. 13.8 gives the replacement text. **Request:** the orchestrator applies it at integration, or adds the path to this assignment.

**T-06 Gated tabs stay in the controller.** The React adapter renders every tab as `disabled data-ui-gated data-ui-disabled="..."` and relies on the controller to enable it, which conflicts with the shared rule not to disable usable native descendants before upgrade. This contract keeps the legacy gate in the controller (6.1) so the adapter needs no behavioural edit. **Alternative:** the adapter renders `disabled={item.disabled}` (host-owned native disabled) and the gate is removed. That is a React change beyond the bounded edit. **Recommendation:** keep the gate now; remove it when the React adapters are rebuilt. Affects TABS-105, 114.

**T-07 `hasTabbable` is local.** The source's `useHasTabbableChild` has no counterpart in `src/internal`. Tabs implements it as a pure function (6.7) with the reading limits stated there. If another family needs it, the orchestrator may move it to `navigation.ts`. No decision needed unless that is wanted.

**T-08 React adapter bounded edit.** `TabsProps` in `src/react/tabs.tsx` extends `TabsOptions`, so every new option would become React props, which is new React API. The bounded edit is a `Pick<TabsOptions, 'value' | 'defaultValue' | 'activation' | 'orientation' | 'onValueChange'>`. The `onValueChange` request type changes with T-02. Confirm that this edit is within "bounded compatibility edits". Affects TABS-114 (static).

**T-09 The `empty` token on the root** is defined here as "no `tab` part is present" (section 9) because the shared rules require each family to define it. Confirm.

**T-10 `shouldFocusWrap` has no attribute.** The element base maps a boolean attribute by presence, so a default-true boolean cannot be switched off from HTML. Hosts use `.options`. If an attribute is wanted, the base would need either an enum-valued boolean or a negated attribute (for example `no-focus-wrap`). **Recommendation:** none now. Affects TABS-003.

**T-11 Part naming.** `panels` is accepted as an inert grouping part (the source's `TabPanels`); the source's `Tabs`, `TabList`, `Tab`, `TabPanel` map to the root, `list`, `tab`, `panel` parts that the old controller already used. Confirm that `panels` is acceptable as a documented no-op, and that no `data-ui-part="indicator"` equivalent exists in the shared vocabulary (D-046) to reuse.

**T-12 Harness custom properties.** P-2 relies on `componentFile`'s style audit treating a custom property name (`--ui-tabs-indicator-left`) as an ordinary property in `styleOwnership`. The audit reads `element.style.item(i)`, which lists custom properties in all three engines (to be confirmed by the spike); if it does not, P-2 cannot be tested and should be declined.

### 13.2 Proposals (Keel decisions, not in the source or the brief)

| ID | Proposal | Reason | Affected |
| --- | --- | --- | --- |
| P-1 | Inactive panels get both `hidden` and `inert`; an exiting panel is `inert` but not yet `hidden` | The source marks inactive force-mounted panels `inert` (they stay visible so they can animate); the old Keel controller used `hidden`. Both together keep the panel out of the accessibility tree and out of interaction even if a host stylesheet overrides `hidden`, and let an exit finish visibly | TABS-006, 009, 108 |
| P-2 | An optional `indicator` part receives four measured custom properties (6.10) | TABS-010 needs a moving indicator whose behaviour can be observed; measurement is behaviour, look is host CSS. Decline: indicator is plain host markup, TABS-110 and the geometry rows of TABS-010 are dropped | TABS-010, 110 |
| P-3 | Space on a focused link tab calls `click()` once on keyup | The tab pattern expects Space; a native anchor ignores it. The click takes part in all link rules | TABS-008 |
| P-4 | The host-renderer interface for panel presence is `panelMount: 'retained' \| 'selected'`, `forceMountKeys`, `ui-view-change` and `refresh({viewRevision})` | The brief requires lazy and retained presence "through the explicit host-renderer interface"; `shouldForceMount` is per-element in the source but an unmounted panel has no element to carry it | TABS-011, 109 |
| P-5 | In automatic mode, focus entering the list while nothing is selected requests the entry tab | Source parity (the collection's focus-entry rule selects the first tab); needed so a controlled tab set with `value: null` becomes usable by keyboard | TABS-002 |
| P-6 | `ui-action` is emitted for link tabs only | A button tab's activation is the selection itself; a second event would only duplicate it | TABS-008 |

### 13.3 Source differences (orchestrator-classified, not user-approved)

| ID | Source behaviour | Keel behaviour | Reason | Affected |
| --- | --- | --- | --- | --- |
| SD-1 | A tab is selected on press down (`onPressStart`); `shouldSelectOnPressUp` is opt-in (default on for links) | Selection is requested at the native click (press up) for every tab (decision D-006) | One activation authority; works for keyboard, assistive technology and programmatic clicks | TABS-001, 103 |
| SD-2 | `keyboardActivation` defaults to `'automatic'` | `activation` defaults to `'manual'` (D-019) | Existing Keel decision; automatic is implemented | TABS-001, 002 |
| SD-3 | `aria-controls` only on the selected tab | on every tab whose panel is present | Preserved Keel markup; harmless and complete | TABS-005, 102 |
| SD-4 | Inactive panels are unmounted unless `shouldForceMount` | Default `retained`: all panels stay mounted, hidden and inert. Lazy mounting is a host-renderer boundary (`panelMount: 'selected'`) | Ordinary controllers never create or remove host content; Keel's existing policy (mounted panels) | TABS-006, 011, 109 |
| SD-5 | `shouldForceMount` is a per-panel prop | option `forceMountKeys` (a set of keys) | An unmounted panel has no element to carry an attribute | TABS-011 |
| SD-6 | Link tabs: activation opens the link through the router and resets the selection to what it was; arrow navigation onto a link in automatic mode navigates | Native navigation untouched; an eligible plain activation also requests selection; `ui-action` notifies; arrow navigation onto a link only requests selection | The host owns routing (shared rules, section 1); the brief requires native modifier and target behaviour and no duplicate requests | TABS-008 |
| SD-7 | Vertical lists answer to all four arrows; horizontal lists to Left and Right only; Ctrl+Home and Ctrl+End jump to the ends; Shift+arrow is plain navigation | the same arrows; Ctrl, Meta and Alt combinations are ignored; Shift is plain navigation; Page keys unhandled (as the source) | No platform shortcut conflicts; Ctrl+Home keeps its native meaning | TABS-003 |
| SD-8 | Inactive force-mounted panels are `inert` with `data-inert="true"` | `inert` and `hidden`, no `data-inert` (the native attribute is the state) | P-1 | TABS-006 |
| SD-9 | `TabPanels` writes `--tab-panel-width` and `--tab-panel-height` and animates the size change when the element has a size transition | Not implemented. `panels` is an inert host grouping part | Appearance; detecting a CSS size transition needs author CSS in the suite (G-4). It can be added later as a measured-geometry service if wanted | none |
| SD-10 | Contexts, render props, `className`, `style`, `render`, `slot`, `children` functions, `items`, `dependencies`, `idScope`, `addIdAndValue`, state objects | None (framework integration); the collection is the host's DOM | Shared rules: no new React API in this phase | none |
| SD-11 | All tabs disabled: the first key is selected | the same (source parity); differs from the old controller (B-2) | Source parity | TABS-004 |
| SD-12 | Focus entering the collection or moving to a tab by script may select it in automatic mode | Only navigation keys, typeahead and entry with nothing selected request selection; programmatic `focus()` does not | A script moving focus should not change committed state | TABS-002 |
| SD-13 | `onSelectionChange` is not called with a null key | Same: a request always carries a key; recovery uses `ui-value-change` with `reason: 'recovery'` (T-03) | | TABS-107 |
| SD-14 | Press events (`onPress*`, `PressEvent.x`, `y`, `key`, `continuePropagation`), hover and focus callbacks | Native events and pseudo-classes; the press service's phases are internal (decision D-022) | Native equivalent | TABS-103 |

### 13.4 Native equivalents and exclusions

Native: `:hover`, `:focus`, `:focus-visible`, `:focus-within`, `focusin` and `focusout`, `href`, `target`, `rel`, `download`, `hreflang`, `ping`, `referrerpolicy` on `<a>`, `dir`, `lang`, `id`, `hidden`, `inert`, the `aria-*` labelling attributes, form participation of the controls inside panels. Excluded as framework or appearance: contexts, `render`, `slot`, `className`, `style`, render-prop functions, `routerOptions`, `suppressHydrationWarning`, the size animation variables of `TabPanels`, hover and focus ring styling, the look of the indicator and of enter and exit animations.

### 13.5 What this draft relies on that the worker could not check

- That preventing the keydown and keyup defaults of Space on a `<button>` stops its click in all three engines (needed by the typeahead Space rule, TABS-104). If an engine still clicks, the rule becomes "Space continues a search only while the buffer is active and the click is cancelled in the press service's suppress path"; this needs the first implementation spike.
- That `touchscreen.tap` runs in each engine (G-6), and that `Alt+Tab` is the right sequential key for WebKit on macOS.
- That `getAnimations({subtree: true})` sees an animation the host starts in a `ui-value-change` listener, and a CSS animation started by the new `data-ui-transition` attribute, at the moment `waitForAnimations` is called after the event. This follows from reading `presence.ts`, not from running it.
- That a `ResizeObserver` reports a tab's text-driven size change in an unstyled fixture within one frame in each engine (TABS-110).
- That `element.click()` on an anchor in a hash-link fixture navigates within the harness page in all three engines without opening a page.
- That the harness's style audit accepts custom property names (T-12).
- That `aria-disabled` buttons do not take focus from a prevented `mousedown` in WebKit and Firefox (TABS-103).
- The fixture `F-vertical` relies on `<br>` stacking unstyled inline buttons; if an engine does not stack them the layout guard fails the case rather than skipping it.

### 13.6 Changes to existing Keel code, and every breaking change

Files replaced: `src/behaviours/tabs/index.ts` (rewritten, with further files in that directory) and `src/elements/tabs.ts` (rewritten on `UiElement`). `src/react/tabs.tsx`: only the narrowing of `TabsProps` (T-08) and, if T-02 is accepted, nothing else (it passes `onValueChange` through). The package `exports` entries `./behaviours/tabs` and `./elements/tabs` already exist. The preserved CSS needs no edit; hosts add one selector (B-9). The old Vitest specs (`src/lifecycle.spec.tsx`) never ran (decision D-009) and are left in place; they still type-check.

| ID | Old behaviour | New behaviour | Hosts affected |
| --- | --- | --- | --- |
| B-1 | `ui-value-request` and `onValueChange` reason `'activate'` or `'navigate'` | `'pointer'`, `'touch'`, `'pen'`, `'keyboard'`, `'virtual'` (explicit activation) or `'focus'` (automatic activation) (T-02) | any host reading `reason` |
| B-2 | a disabled selected tab showed nothing selected and no panel; all tabs disabled showed no panel | a disabled selected tab stays `aria-selected="true"` with its panel shown; all disabled: the first tab is selected | hosts using disabled keys with selection |
| B-3 | a tab without a panel, or a panel without an `id`, threw (`Missing panel for ...`, `requires a stable ID`) | accepted (missing panel: no `aria-controls`; missing id: generated) | none (a relaxation) |
| B-4 | inactive panels were `hidden` at once | inactive panels are `inert` at once and `hidden` after their exit presence (the next microtask without animations) | hosts that read `hidden` synchronously after a click |
| B-5 | the controller never wrote a panel `tabindex` (React rendered a static `tabIndex={0}`) | the selected panel's `tabindex` is `0` only if it has no tabbable descendant; the controller owns it while attached | React tabs with tabbable panel content (the static `tabindex` is withdrawn) |
| B-6 | every tab had `aria-controls` | every tab with a present panel has it | none |
| B-7 | element attributes `input-value` and `default-open` observed (no effect); `show()` and `hide()` proxied to missing methods | not observed; the methods are removed | none in practice |
| B-8 | the element waited for a list, a tab and a panel before becoming ready | it waits for the list only; an empty tab set is ready | hosts that tested `data-ui-ready` as "has tabs" |
| B-9 | `disabled` came from native `disabled` or a gated attribute only, so `.ui-tab:disabled` matched | tabs disabled by `disabledKeys`, the group or `data-ui-disabled` carry `aria-disabled="true"`, which `.ui-tab:disabled` does not match | hosts add `.ui-tab[aria-disabled='true']` beside `:disabled` in their CSS |
| B-10 | plain `Error`s for duplicate or missing identities | `CollectionError` and `TabsStructureError` (still `Error` subclasses) with new messages | hosts matching message text |
| B-11 | vertical lists answered to Up and Down only | vertical lists answer to Up, Down, Left and Right (RTL reversed) (SD-7) | none expected |
| B-12 | Additive: typeahead; `value` accepts numbers; options `disabled`, `disabledKeys`, `shouldFocusWrap`, `panelMount`, `forceMountKeys`; events `ui-value-change`, `ui-action`, `ui-view-change`; readouts and `focusKey`; the indicator part; automatic entry request when nothing is selected | | none |

### 13.7 Approval state

`contract-ready` is not set. Awaiting the orchestrator: decisions on T-01 to T-12, P-1 to P-6, and the classification of SD-1 to SD-14. The draft is complete enough to implement against once those are answered; nothing is silently approved. If P-2 is declined, the rows marked **P-2** and TABS-110 are removed and `styleOwnership` is `[]`.

### 13.8 Replacement text for the Tabs section of `packages/design-system/docs/contracts.md` (for T-05)

> ## Tabs
>
> Parts: `list` (the tablist); `tab` parts (native `button` or `a[href]`, inside `list`, with `data-ui-key`, legacy `data-ui-value`); `panel` parts with the same keys; optional `panels` (host grouping) and `indicator`. Options: `value`, `defaultValue`, `activation` (`manual` default), `orientation` (`horizontal` default), `disabled`, `disabledKeys`, `shouldFocusWrap` (default true), `panelMount` (`retained` default or `selected`), `forceMountKeys`; direct callbacks `onValueChange`, `onValueCommit`, `onAction`, `onViewChange`. Events: `ui-value-request` (cancelable), `ui-value-change`, `ui-action` (link tabs), `ui-view-change` (lazy panels). Element: `ui-tabs`.
>
> Owned: list `role`, `aria-orientation`, `data-ui-orientation`; root `data-orientation`, `data-ui-orientation`, `data-ui-state`; tab `role`, `aria-selected`, `aria-controls`, `aria-disabled`, `tabindex`, `data-ui-state`, `data-active`, `data-label` (normalised text, used by CSS to reserve the selected font-weight width); panel `role`, `aria-labelledby`, `hidden`, `inert`, `tabindex`, `data-ui-transition`; generated ids when missing. Selected tabs use the strong font weight; an invisible bold copy of `data-label` reserves its width.
>
> Exactly one eligible tab is sequentially focusable. Arrows follow orientation and direction; Home and End go to the ends; typing moves focus. Manual activation selects on Enter, Space or a click; automatic activation selects as focus moves. Controlled hosts accept a request by assigning `value`. A disabled tab can be selected but not activated. Invalid uncontrolled values choose the first eligible tab; invalid controlled values show no panel. Retained panels are hidden and inert; lazy panels are mounted by the host when `ui-view-change` asks and acknowledged with `refresh({viewRevision})`. Exiting panels stay visible and inert until their animations finish.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 3e692f9. These amendments override anything above that conflicts with them.

- **A-1 (T-01).** Implemented centrally (decision D-052, FOUNDATION-044): `scanCollection(root, selector, sectionSelector, { keyAttributes: ['data-ui-key', 'data-ui-value'] })`. Do not write a private scan.
- **A-2 (T-02, B-1).** Request reasons use the D-046 collection vocabulary (`pointer`, `touch`, `pen`, `keyboard`, `virtual`, `focus`, plus `recovery` for A-3); recorded as a breaking change. Update `src/react/tabs.tsx` only as far as it must to keep compiling and behaving.
- **A-3 (T-03).** Approved: an uncontrolled recovery commit emits `ui-value-change` with `reason: 'recovery'`.
- **A-4.** T-04, T-06, T-07, T-08 (the `Pick`-narrowed props are a bounded edit), T-09, T-10 and T-11 are confirmed as written.
- **A-5 (T-05).** The orchestrator updates the Tabs section of `packages/design-system/docs/contracts.md` at integration from your section 13.8 text; do not edit that file.
- **A-6 (T-12, P-2).** Approved: the style audit lists inline custom properties (proved by the colour-swatch family's `--ui-color-swatch-color`). Style ownership `[data-ui-root="tabs"] [data-ui-part="indicator"]` → the four `--ui-tabs-indicator-*` properties only.
- **A-7.** P-1, P-3 to P-6 are accepted as orchestrator-classified decisions. SD-1 to SD-14 (including selection on the native click rather than on pointer down, under D-006) and B-2 to B-12 are recorded compatibility differences and breaking changes, not user-approved deviations.
- **A-8.** Run the section 13.5 spike first and record each outcome; if one invalidates a row, return a contract issue before implementing that row. Use `pointerPress`/`pointerPressAt` for pointer input (D-047).
- **A-9.** Before implementing: delete your untracked draft of this contract, merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Recorded by the orchestrator on 2026-11-30 under contract change control; text corrections only.

- **R2-1 (section 2.5 and TABS-013, TI-1).** Replacing a required structural part (for example the `list`) reattaches the controller with the element's preserved uncontrolled value (decision D-051), so an uncontrolled selection survives instead of being re-derived. TABS-013 asserts the preserved value.
- **R2-2.** TI-2 to TI-7 are accepted as reported: canonical token order `disabled selected`; disabled-tab cases use real mouse input and page focus; a focused tab dropped to the body by a DOM move is refocused (TI-4, added behaviour, needed for TABS-107 in Chromium); exiting panels tracked as a key set in T with generations in P; touch requires `hasTouch` on the file context; `aria-disabled="true"` is written for tabs disabled by `data-ui-disabled`.
