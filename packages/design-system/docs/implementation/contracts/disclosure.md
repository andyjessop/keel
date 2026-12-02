# Disclosure contract

Status: **DRAFT, revision 0. Not frozen.** Written by the disclosure worker for orchestrator review under D-021. Nothing here is approved until the orchestrator freezes it. Every proposal that changes a behavioural guarantee, adds a shared-service interface or removes a source capability is labelled `P-nn` (proposed difference) or `C-nn` (contract issue) and is collected in sections 10 and 11. The worker cannot approve its own omissions.

## 1. Identity and authority

| Field | Value |
| --- | --- |
| Family ID | `disclosure` |
| Public name | Disclosure |
| Tag | `ui-disclosure` (new; no element existed before) |
| Owned parts | `Disclosure` (the `ui-disclosure` root, its `trigger` part and its `panel` part) and `DisclosurePanel` (the `panel` part, `data-ui-part="panel"`) |
| Contract revision | 0 (draft). Hash: not yet computed (`assignments/disclosure.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (verified against the working tree) |
| Conventions | `packages/design-system/docs/implementation/conventions.md`, revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` (verified) |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` (verified) |
| Brief | `docs/component-kit/components/disclosure.md`, sha256 `2e12bc3705ba6fab21099774b73fde31d843b5251c6dc57f72d3eae9c35f287d` (verified) |
| Keel base commit | Assignment `baseCommit` `836bb38ec2b5879853363e1ab1068c47ad1a5fa9`. The worktree was then fast-forwarded to `f32f847` (`git merge components/implementation`, as instructed by the coordinator; it adds D-048 the sequential engine runner, D-049, the text-field family and the tabs dispatch, and changes nothing this contract relies on). `assignments/disclosure.json` is identical in content to `assignments-disclosure.json`. Branch `comp/disclosure`. |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source symbols | `Disclosure`, `DisclosureContext`, `DisclosurePanel`, `DisclosurePanelProps`, `DisclosurePanelRenderProps`, `DisclosureProps` (react-aria-components and react-stately), `DisclosureRenderProps`, `DisclosureStateContext`, and the closure in section 3.2 (`DisclosureState`, `AriaDisclosureProps`, `LabelAriaProps`, `Key`, render and slot types) |
| Source links | [Disclosure.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Disclosure.tsx), [useDisclosure.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/disclosure/useDisclosure.ts), [useDisclosureState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/disclosure/useDisclosureState.ts) |
| Audit sections | `reference/react-aria-audit.md` "### Disclosure and DisclosureGroup" |
| Dependencies | None (assignment `dependencies: []`). Shared services consumed through their public interfaces: `controller.ts` (`lifetime`, `part`, `owned`, `generateId`), `machine.ts`, `scope.ts`, `events.ts`, `state.ts`, `press.ts` (K02, activation and Enter-repeat suppression), `presence.ts` (K24), `elements/base.ts`. Capability IDs (`docs/component-kit/reference/capability-catalogue.json`): K01 native activation, K07 controlled and uncontrolled value channels, K10 expansion state, K12 naming and relationships (the labelling rules here), K24 presence, K28 upgrade, cleanup and reconnection, K29 public state projection. |
| Implementation levels | Native `<details>`/`<summary>` with no element: **level 2** (declarative, section 2.2). Native composition enhanced by the controller: **level 3** (native enhancement). Custom button and panel composition: **level 4** per the audit (the controller coordinates two parts, hidden-until-found reveal and presence). Both enhanced compositions use the same controller and the same `ui-disclosure` tag. |

### Source evidence note

The slice (`slices/disclosure.json`: 32 records, 136 field rows) lists declarations only. For behaviour I read `useDisclosure.ts` and `useDisclosureState.ts` verbatim from the pinned commit. `Disclosure.tsx` was returned to me summarised by the fetch tool, not verbatim, so statements about it (slots, the group-state lookup, data attributes, the default `group` role, `Provider` clearing `ButtonContext` for panel children, no inner region element) rest on that summary (C-09). The source facts the contract depends on:

1. `useDisclosureState` is `useControlledState(isExpanded, defaultExpanded || false, onExpandedChange)`. In controlled mode `onExpandedChange` is called with the requested value and nothing changes until the prop does. In uncontrolled mode it is called on a real change. So the source callback is both Keel's request and, uncontrolled, its change notification.
2. The trigger gets `aria-expanded`, `aria-controls` (panel id), `id`, and `isDisabled`. A keyboard press toggles on press start; any other pointer type toggles on press end; a disabled trigger never toggles.
3. The panel gets `id`, `role="group"` (overridable to `region`), `aria-labelledby=<trigger id>`, and `aria-hidden={!isExpanded}`.
4. The panel's `hidden` is `until-found` while collapsed and removed while expanded. On `beforematch` the source calls `state.toggle()` and re-applies `hidden="until-found"` one animation frame later (the browser removes `hidden` after the event). The source does not check `isDisabled` there.
5. It writes `--disclosure-panel-width` and `--disclosure-panel-height` on the panel: `auto` or `0px` at first render, pixel `scrollWidth`/`scrollHeight` while animating, `auto` after an expansion's animations finish, `0px` plus a deferred `hidden="until-found"` after a collapse's animations finish.
6. `Disclosure` inside a `DisclosureGroup` takes its expanded state from `expandedKeys.has(id)` and its disabled state from `props.isDisabled || group.isDisabled`; toggling calls `toggleKey(id)`. That is DisclosureGroup's family; this contract only makes item identity and the request protocol reusable (section 9).

### Engine facts measured for this draft

Throwaway Playwright scripts (not in the repository; Chromium 159, Firefox 159, WebKit 27.2). All three engines agreed on each fact unless stated; the contract depends on them.

1. `<details>`: a click on `<summary>` toggles `open` synchronously and fires one `toggle` event later. `preventDefault()` on the click stops the toggle completely. Enter and Space on a focused summary dispatch a `click`, so cancelling the click cancels the keyboard path too. `beforetoggle` does **not** fire on `<details>` in any of the three engines, so a platform-initiated change of `open` cannot be vetoed beforehand.
2. A held Enter fires one `click` per `keydown` repeat on both a `<button>` and a `<summary>` (3 repeats gave 3 clicks). A held Space gives one click. `press.ts` already calls `preventDefault()` on repeated Enter `keydown`; with that, a held Enter gives one click on a summary (measured).
3. `toggle` events coalesce and arrive in a later task; handlers must read `details.open` instead of trusting event order. Setting `open` back to the old value before the event fires still produces events, so the controller samples `details.open` and compares it with its own state.
4. Fragment navigation (`location.hash = '#id'`) to an element inside a closed `<details>` opens it and fires `toggle` only; no `beforematch` fires on the details. It is the real platform reveal path (the same "find in page / scroll to fragment" algorithm), but it is script-initiated, not Ctrl+F.
5. `hidden="until-found"` is supported with `beforematch` in all three engines. The panel's computed `content-visibility` is `hidden`, its height is `0`, and Playwright reports it and its descendants as not visible. `beforematch` fires on the panel; the browser then removes the `hidden` attribute **after** the handler returns. Re-asserting `hidden` synchronously in the handler, in a microtask, or in an animation frame is overridden or racy. Re-asserting it from a later task (a `MessageChannel` task, which is what `scope.task` is) holds in all three engines.
6. Inputs inside a `hidden="until-found"` panel and inside a closed `<details>` are skipped by Tab in all three engines (so no `inert` is needed for a settled collapsed panel). In Playwright WebKit Tab does not reach buttons (D-017/D-043); tab-order cases therefore use text inputs.
7. A `hidden="until-found"` panel with no `aria-hidden` is still returned by Playwright's `getByRole('group', {name})` and `ariaSnapshot` in all three engines. With `aria-hidden="true"` it is not. The source writes `aria-hidden` for the same reason, and the contract keeps it.
8. Hiding content (`details.open = false`, or `hidden="until-found"`) while focus is inside it does not move focus synchronously. `document.activeElement` is still the inner input immediately afterwards and, in a `toggle` handler for a script close and for a `name`-group close, still the inner input. It becomes `<body>` only at a later rendering update. So the controller must move focus before it hides (custom) or at the `toggle` observation (native).
9. `<details name="g">` exclusivity works in all three engines: opening one fires `toggle` open on it and `toggle` closed on the other.
10. Disabling a focused `<button>` leaves it as `document.activeElement` in all three engines, but a disabled button cannot be focused by `focus()`.

## 2. Public anatomy

### 2.1 Compositions

One tag, one controller, two compositions chosen by the trigger element:

| Composition | Trigger | Detected when | Native authority | Level |
| --- | --- | --- | --- | --- |
| **Native** (N) | `<summary data-ui-part="trigger">` that is the child summary of a `<details>` | the trigger part is a `<summary>` | `details.open`, the platform's own toggle, find-in-page opening and `name` exclusivity | 3 |
| **Custom** (C) | `<button data-ui-part="trigger">` | the trigger part is a `<button>` | none; the controller owns the panel's `hidden` | 4 |

The panel is `[data-ui-part="panel"]` in both. A trigger that is neither a `<summary>` nor a `<button>` is invalid structure (section 2.4).

### 2.2 Markup

Custom composition (enhanced, level 4). The heading is host markup; the controller never writes to it.

```html
<ui-disclosure data-ui-key="shipping">
  <h3><button type="button" data-ui-part="trigger">Shipping details</button></h3>
  <div data-ui-part="panel">
    <p>Panel content</p>
  </div>
</ui-disclosure>
```

Native composition (enhanced, level 3). The wrapper's only purpose is the lifecycle boundary; the `<details>` stays a native details element.

```html
<ui-disclosure data-ui-key="shipping">
  <details>
    <summary data-ui-part="trigger">Shipping details</summary>
    <div data-ui-part="panel">
      <p>Panel content</p>
    </div>
  </details>
</ui-disclosure>
```

Declarative variant (level 2, no controller, no element). This is the "simple disclosure" of the kit. It is complete and accessible by itself and is the baseline case of DISCLOSURE-001:

```html
<details>
  <summary>Shipping details</summary>
  <p>Panel content</p>
</details>
```

It has no `disabled`, no request/commit protocol, no `aria-controls`, no group role or labelling, no panel size properties and no stable key. It is the capability boundary of the native subset. The existing Keel `Accordion` (`src/native/overlays.tsx`, a `<details class="ui-accordion">` with a summary and a content div) is exactly this variant and is **unchanged**.

| Part | Selector | Cardinality | Requirements | Missing or duplicate |
| --- | --- | --- | --- | --- |
| Root | `ui-disclosure`, or any connected element passed to `attachDisclosure` (for the native composition this may be the `<details>` itself) | exactly one | Carries `data-ui-root="disclosure"` while attached. `data-ui-key` (optional, section 3.1) is read from it. | Not connected: `attachDisclosure` throws `attachdisclosure requires a connected root`. A second attachment throws `disclosure is already attached`. |
| Trigger | `[data-ui-part="trigger"]` | exactly one | `<button>` (C) or the `<summary>` of a `<details>` (N). For N the `<details>` is the summary's parent and must be inside the root or be the root. | None: the element waits and stays `data-ui-ready="false"` without reporting an error (a late part is legal). Direct attachment throws `Expected one trigger part in …, found 0`. Duplicate: throws `Expected one trigger part in …, found 2` (the element reports it and stays unready). Wrong element type: throws `disclosure trigger must be a native button or summary`. A `<summary>` whose parent is not a `<details>`: throws `disclosure summary trigger must be the summary of a details element`. |
| Panel | `[data-ui-part="panel"]` | exactly one | A descendant of the root. It must not contain the trigger, must not be an ancestor of it, and for N it must be inside the `<details>` and not inside the `<summary>`. It need not be a `div`. It must not be a `<details>`. | Missing or duplicate: as the trigger (`Expected one panel part …`). A panel that contains the trigger throws `disclosure panel must not contain the trigger`. A panel outside the details in N throws `disclosure panel must be inside the details element`. |
| Content | anything inside the panel | any | Host-owned. Never rendered, cloned, moved, removed or portalled. Content is retained in the DOM while collapsed, and its form controls stay in the form (section 4). | n/a |

Nested instances. A `ui-disclosure` (or any element with `data-ui-root`) inside the panel is a separate instance. All part queries use `part()`/`owned()` from `controller.ts`, so an outer disclosure never claims an inner one's trigger or panel. The native `<details>` of an unenhanced inner accordion is host content and is untouched.

Structure changes are handled by `UiElement`. The structural identities are `[trigger, panel]`; a change destroys and reattaches the controller (section 5.8, C-04).

### 2.3 Module imports and registration

| Import | Effect |
| --- | --- |
| `@keel/design-system/elements/disclosure` | Side-effect import. Exports `DisclosureElement`, registers `ui-disclosure` once. Importing again is a no-op. A different class for `ui-disclosure` throws (`register()` in `base.ts`). Imports nothing that touches React, Redux or CSS. |
| `@keel/design-system/behaviours/disclosure` | No registration, no top-level `window`/`document`/`HTMLElement`. Exports `attachDisclosure`, `DisclosureOptions`, `DisclosureHandle`, `ExpandedRequest`, `ExpandedChange`, `ExpandedReason`, `EXPANDED_REASONS`, `PANEL_ROLES`. Section 9 lists what DisclosureGroup may rely on. |

The package `exports` entries are added by the orchestrator (conventions section 2). The browser suite imports `/build/elements/disclosure.js` and `/build/behaviours/disclosure.js`. No React adapter is added or changed.

### 2.4 Plain-JavaScript initialisation

Element, uncontrolled (the committed state is the element's):

```js
import '@keel/design-system/elements/disclosure';

const disclosure = document.querySelector('ui-disclosure');
disclosure.options = { defaultExpanded: true, panelRole: 'region' };
disclosure.addEventListener('ui-expanded-change', (event) => {
  if (event.target !== disclosure) return; // nested disclosures bubble their events
  console.log(event.detail.key, event.detail.value, event.detail.reason);
});
disclosure.expand(); // a request with reason 'command'
```

Element, controlled (the host owns the committed value; the user and the platform only ask):

```js
disclosure.options = { expanded: false };
disclosure.addEventListener('ui-expanded-request', (event) => {
  if (event.target !== disclosure) return;
  // event.detail: { value: boolean, key: string | null, reason, originalEvent? }
  if (allowed(event.detail)) disclosure.options = { ...disclosure.options, expanded: event.detail.value };
  // Doing nothing is a refusal. event.preventDefault() is not needed in controlled mode.
});
```

A host that coordinates several items (the protocol DisclosureGroup will package; section 9) sets every item controlled before it attaches, answers each request, and merges into the item's existing snapshot:

```js
const items = [...root.querySelectorAll('ui-disclosure')];
for (const item of items) item.options = { expanded: false };       // before the item attaches
root.addEventListener('ui-expanded-request', (event) => {
  const { key, value } = event.detail;                                // key comes from data-ui-key
  for (const item of items) {
    const own = item.dataset.uiKey === key;
    const expanded = own ? value : (value ? false : item.options.expanded); // single expansion
    item.options = { ...item.options, expanded };
  }
});
```

Direct attachment (same controller, callbacks instead of DOM events):

```js
import { attachDisclosure } from '@keel/design-system/behaviours/disclosure';

const handle = attachDisclosure(root, {
  defaultExpanded: false,
  onExpandedRequest: (request) => request.reason !== 'find', // return false to cancel (uncontrolled only)
  onExpandedChange: (change) => console.log(change.value),
});
handle.expand();
handle.update({ disabled: true });   // complete snapshot: everything not listed reverts to its default
handle.refresh();
handle.destroy();                    // idempotent
```

## 3. API mapping

### 3.1 Keel options

`DisclosureOptions` is one complete snapshot. `update()` and `.options` replace it; an omitted field reverts to its default. All fields are optional.

| Option | Attribute (on `ui-disclosure`) | Type and allowed values | Default | Initial, update and reset semantics | Owner and reflection | Requirements |
| --- | --- | --- | --- | --- | --- | --- |
| `expanded` | none. Never an attribute (a presence-only boolean cannot express a controlled `false`, and an attribute must not be mistaken for the native `open`) | boolean or `undefined` | `undefined` | Defined at first attachment selects **controlled** expansion (section 4). `undefined` is uncontrolled. `null` and any non-boolean are invalid. Control mode is fixed per attachment: an `update()` that switches it is rejected (conventions section 4, C-05). | Host owns the committed value | 002, 102, 007 |
| `defaultExpanded` | `default-expanded` (presence) | boolean | `false` in C. In N: the `<details>`'s `open` attribute as authored when the controller attaches, else `false` (P-15) | Applied once per attachment, including reattachment after a structure change or reconnect when nothing was preserved (C-04). Ignored when `expanded` is defined. Never applied by `update()`. | Uncontrolled initial value | 001, 002, 101 |
| `disabled` | `disabled` (presence; `disabled="false"` is still disabled) | boolean | `false` | Blocks user, command and platform-initiated expansion changes. Does not change the committed value and does not close an open disclosure. Does not gate the host's own `expanded` value channel (P-09). | Controller writes the trigger's `disabled` (C) or `aria-disabled` (N), and the `disabled` token on the root | 004 |
| `panelRole` | `panel-role` | `group` or `region` | `group` | Written as the panel's `role` while attached. A `region` panel is named by its trigger unless the host labels it. An invalid attribute value is ignored (the base parser treats it as absent); an invalid property throws. Maps `DisclosurePanelProps.role` (P-08). | Controller owns the panel's `role` | 006 |
| `skipAnimation` | `skip-animation` (presence) | boolean | `false` | A collapse applies its final state in the same step: no `data-ui-transition`, no wait for animations. Ignored in N, which never waits. Read at each transition, so changing it during an exit leaves that exit alone. | Controller | 106, 107 |
| `onExpandedRequest` | n/a (element: `ui-expanded-request`) | `(request: ExpandedRequest) => boolean \| void` | none | Direct attachment: returning `false` cancels (uncontrolled only). The element replaces it with the cancelable event. | Host | 102, 103, 114 |
| `onExpandedChange` | n/a (element: `ui-expanded-change`, C-01) | `(change: ExpandedChange) => void` | none | Direct attachment: called after an accepted **uncontrolled** change has been applied. The element replaces it with the event. | Host | 103, 115, 114 |

`ExpandedReason` is `trigger` (the trigger was activated), `command` (`expand()`, `collapse()`, `toggle()` or `setExpanded()`), `find` (the browser revealed the collapsed panel through `beforematch`, C only), `native` (the `<details>` was opened or closed by something other than this controller: a script, the platform's find or fragment reveal, or a `name` group, N only). `EXPANDED_REASONS` is that tuple, in that order.

`ExpandedRequest` is `{ value: boolean, key: string | null, reason: ExpandedReason, originalEvent?: Event }`. `value` is the **requested expanded state**. `key` is the root's `data-ui-key`, or `null`. `originalEvent` is the click (`trigger`), the `beforematch` event (`find`), or the `toggle` event (`native`); it is absent for `command`. `ExpandedChange` is `{ value: boolean, key: string | null, reason: ExpandedReason }`.

Identity. The disclosure's key is the root's `data-ui-key` attribute, read when a request or change is built (so a host can change it at any time). It is host-owned, optional, a non-empty string when present (source `id?: Key`, which allows numbers; Keel keys are strings, P-05). An empty `data-ui-key` is invalid structure: direct attachment throws `TypeError: disclosure key must not be empty` and the element reports it and stays unready. The controller never enforces uniqueness; that belongs to the coordinating family.

Validation. A direct `attachDisclosure()` or `update()` with an invalid value throws `TypeError` naming the option, and an invalid `update()` leaves state unchanged (the machine rejects before commit). Invalid means: a non-boolean `expanded` (including `null`), `defaultExpanded`, `disabled` or `skipAnimation`; a `panelRole` outside its enumeration; a callback that is not a function. Through the element, an out-of-range enumerated attribute is ignored (treated as absent); an invalid property on `.options` throws from the setter and the previous accepted snapshot stays in force (D-038).

### 3.2 Source member mapping

Slice `slices/disclosure.json`: 32 records, 136 field rows. `DisclosureProps` (react-aria-components) has 80 fields, 70 of them inherited DOM and global members; `DisclosurePanelProps` has 82, 70 of them DOM and global members plus 7 labelling and id members. Every behavioural member has its own row. Inherited DOM members are enumerated in native groups. Dispositions: `implement`, `native` (native equivalent), `derived` (a Keel output replaces the input), `integration-deferred`, `appearance-deferred`, `compat-difference` (needs a `P-nn`), `elsewhere` (belongs to another family).

#### Behavioural members

| Source member | Source behaviour and default | Class | Keel surface | Disposition and rule | Requirements |
| --- | --- | --- | --- | --- | --- |
| `Disclosure` (component) | A `div` with a trigger button slot and a panel; data attributes `data-expanded`, `data-disabled`, `data-focus-visible-within` | behaviour | `ui-disclosure` + `attachDisclosure` | implement (C level 4, N level 3) | all |
| `Disclosure.DisclosureProps.id` | Key of this disclosure in the group's `expandedKeys`; generated when absent | behaviour | root `data-ui-key` | implement as identity only. Keel keys are strings (P-05). The DOM `id` is not the key. | 110 |
| `DisclosureProps.isExpanded` (also `react-stately` `DisclosureProps.isExpanded`, `AriaDisclosureProps.isExpanded`) | Controlled expansion | behaviour | `expanded` | implement as the expansion channel: a cancelable `ui-expanded-request`, then the host assigns the accepted snapshot | 002, 102 |
| `DisclosureProps.defaultExpanded` (same three declarations) | Uncontrolled initial value, default `false` | behaviour | `defaultExpanded` / `default-expanded` | implement; N also adopts the authored `open` (P-15) | 001, 002, 101 |
| `DisclosureProps.onExpandedChange` (same three declarations) | Called with the requested boolean: in controlled mode on request, in uncontrolled mode on a real change | behaviour | `ui-expanded-request` then, uncontrolled, `ui-expanded-change` | implement as two events (P-01, C-01) | 002, 102, 103, 115 |
| `DisclosureProps.isDisabled` (also `AriaDisclosureProps.isDisabled`) | Disables the trigger button; group disabled also disables | behaviour | `disabled` | implement; group inheritance is DisclosureGroup's (it sets each item's `disabled`) | 004 |
| `DisclosureProps.slot` | Slot name for context | framework-integration | none | integration-deferred. The trigger and panel are identified by `data-ui-part`. | n/a |
| `DisclosureProps.children` | Content or a render function of `DisclosureRenderProps` | framework-integration | host child nodes | integration-deferred; the render-prop values are the projections in section 7 | n/a |
| `DisclosureProps.className`, `style` | Class and inline style, string or function | appearance | host `class` and `style` | appearance-deferred. The host's own inline style on the panel is subject to the restore rule; controller geometry is separate (section 5.6). | 011 |
| `DisclosureProps.render` (`DOMRenderProps`, `DOMRenderFunction`) | Replace the DOM element | framework-integration | none | integration-deferred | n/a |
| `DisclosureRenderProps.isExpanded` | Selector `[data-expanded]` | behaviour | `data-ui-state` token `expanded` on the root | implement (the token is the CSS-facing name; P-16) | 109 |
| `DisclosureRenderProps.isDisabled` | Selector `[data-disabled]` | behaviour | `data-ui-state` token `disabled` on the root | implement | 109, 004 |
| `DisclosureRenderProps.isFocusVisibleWithin` | Selector `[data-focus-visible-within]`, from `useFocusRing({within: true})` | behaviour | none; the browser pseudo-classes `:has(:focus-visible)` (and `:focus-within`) on the root | native. No Keel attribute and no new state extension (shared rules: do not invent mutable duplicates of browser focus). Proved by a case that the selectors match. | 109 |
| `DisclosureRenderProps.state` (`DisclosureState`) | The state object | behaviour | the handle (`expanded`, `expand`, `collapse`, `toggle`, `setExpanded`) | implement as commands and a readout, below | 108 |
| `DisclosureState.isExpanded` | Current expanded value | behaviour | `handle.expanded` / `element.expanded` (readonly boolean) | implement | 108 |
| `DisclosureState.setExpanded(isExpanded)` | Sets the value (a request in controlled mode) | behaviour | `setExpanded(expanded)` | implement; reason `command` | 108 |
| `DisclosureState.expand()`, `collapse()`, `toggle()` | Convenience setters | behaviour | `expand()`, `collapse()`, `toggle()` | implement; reason `command`; ignored when already in the requested state | 108 |
| `DisclosureContext`, `DisclosureStateContext`, `ContextValue` | React contexts supplying props and state | framework-integration | none | integration-deferred. A coordinating family reads item state through the DOM contract in section 9. | n/a |
| `DisclosurePanel` (component) | The panel `div`; `role` default `group`; `aria-labelledby` the trigger; `aria-hidden` when collapsed; `data-focus-visible-within`; clears `ButtonContext` for its children | behaviour | the `panel` part | implement (sections 5.1 to 5.6) | 006, 104, 105, 106 |
| `DisclosurePanelProps.role` | `'group'` or `'region'`, default `'group'` (brief: source default) | behaviour | `panelRole` / `panel-role` | implement as an option that writes the panel's `role` (P-08) | 006 |
| `DisclosurePanelProps.labelElementType` | Brief: source default `'label'`. The pinned `DisclosurePanel` never renders a label element (its `LabelAriaProps` members are accepted by the type but only `aria-label`/`aria-labelledby` reach the DOM; C-09) | host-rendering | none | not implemented. Keel never renders host content; a host that wants a visible label renders any element and references it with `aria-labelledby` on the panel. Recorded as P-07. | 006 |
| `DisclosurePanelProps.label` | Content for a label; not rendered by the source (as above) | host-rendering | none | as `labelElementType` (P-07) | 006 |
| `DisclosurePanelProps.id` | The panel's `id`; `useDisclosure` generates one | behaviour | host `id`, else generated `ui-disclosure-<n>` | implement (section 5.7) | 104 |
| `DisclosurePanelProps.aria-label`, `aria-labelledby` | Panel labelling; the hook's `aria-labelledby=<trigger id>` is the default | behaviour | host attributes on the panel | implement: host values win; the controller writes `aria-labelledby=<trigger id>` only when the host supplied neither | 006 |
| `DisclosurePanelProps.aria-describedby`, `aria-details` | Descriptions | native | host attributes on the panel | native, host-owned, never written | 006 |
| `DisclosurePanelProps.children` | `ReactNode` content | framework-integration | host child nodes | integration-deferred | n/a |
| `DisclosurePanelProps.className`, `style`, `render` | As `DisclosureProps` | appearance / integration | host | appearance-deferred / integration-deferred | n/a |
| `DisclosurePanelRenderProps.isFocusVisibleWithin` | Selector `[data-focus-visible-within]` | behaviour | `:focus-within` / `:has(:focus-visible)` on the panel | native, as above | 109 |
| `AriaDisclosureProps` (react-aria) | The hook's props: the four members above | behaviour | as above | covered by the rows above | n/a |
| `DisclosureAria.buttonProps` | `id`, `aria-expanded`, `aria-controls`, press handling, `isDisabled` | behaviour | custom trigger: `aria-expanded`, `aria-controls`, `disabled`, generated `id`; press through `press.ts` | implement. Native trigger: `aria-controls` and `aria-disabled`; no `aria-expanded` (the platform exposes expansion for a summary) | 104, 003, 004 |
| `DisclosureAria.panelProps` | `id`, `role: 'group'`, `aria-labelledby`, `aria-hidden={!isExpanded}`, `hidden` for SSR | behaviour | panel `id`, `role`, `aria-labelledby`, `aria-hidden` (C) | implement. `hidden` is the `until-found` projection (section 5.4); the SSR `hidden` form is not needed | 006, 106 |
| `useDisclosure` hidden-until-found and `beforematch` | `hidden="until-found"` when collapsed; `beforematch` toggles and re-applies `hidden` next frame | behaviour | C: controller-owned `hidden`; `beforematch` listener on the panel; N: native details opening observed | implement (section 5.4); disabled and refusal revert the reveal (P-09, P-02, C-02) | 105 |
| `useDisclosure` size variables | `--disclosure-panel-width`, `--disclosure-panel-height` (`auto`, px, `0px`) | behaviour | `--ui-disclosure-panel-width`, `--ui-disclosure-panel-height` on the panel (C only) | implement as functional geometry (P-03, C-03) | 107 |
| `useDisclosure` animation handling | Waits for `getAnimations()` to finish before applying `hidden` and `auto` | behaviour | presence phase (`data-ui-transition`) through `waitForAnimations` | implement (K24, section 5.5). Keel adds no animation. | 106 |
| `DisclosureGroup`, `DisclosureGroupProps`, `DisclosureGroupRenderProps`, `DisclosureGroupState` (react-stately and react-aria-components), `DisclosureGroupStateContext` | `allowsMultipleExpanded`, `isDisabled`, `expandedKeys`, `defaultExpandedKeys`, `onExpandedChange(keys)`, `toggleKey`, `setExpandedKeys` | behaviour | none here | elsewhere: the DisclosureGroup family. This family supplies the item identity (`data-ui-key`), the request protocol and the controlled item channel it will use (section 9). | 110 |
| `Key` | `string \| number` | behaviour | string in `data-ui-key` | implement with P-05 | 110 |
| `RenderProps`, `StyleRenderProps`, `ClassNameOrFunction`, `StyleOrFunction`, `ChildrenOrFunction`, `DOMRenderProps`, `DOMRenderFunction`, `SlotProps` | React rendering types | framework-integration / appearance | none | integration-deferred or appearance-deferred | n/a |
| `LabelAriaProps` (the `label`, `labelElementType`, `id`, `aria-*` members) | Labelling props shared with fields | host-rendering / native | host labelling attributes | rows above | 006 |

#### Inherited DOM and global members (grouped, none is a Keel surface)

| Group | Members | Disposition |
| --- | --- | --- |
| G1 global attributes (6), on both `Disclosure` and `DisclosurePanel` | `dir`, `lang`, `hidden`, `inert`, `translate`, `suppressHydrationWarning` | native and host-owned, except `suppressHydrationWarning` (React-only, integration-deferred). The controller reads the computed `direction` for nothing (the contract has no direction-dependent behaviour). On the panel, `hidden` and `inert` are **controller-owned while attached** (C: section 5.1; initial authored values are restored on destroy), and host-owned in N; `dir`, `lang`, `translate` are never written. |
| G2 mouse (20) | `onClick`, `onClickCapture`, `onAuxClick`, `onAuxClickCapture`, `onContextMenu`, `onContextMenuCapture`, `onDoubleClick`, `onDoubleClickCapture`, `onMouseDown`, `onMouseDownCapture`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseMoveCapture`, `onMouseOut`, `onMouseOutCapture`, `onMouseOver`, `onMouseOverCapture`, `onMouseUp`, `onMouseUpCapture` | native: `addEventListener` on the root or panel (a `…Capture` name is the capture-phase listener). No Keel surface. |
| G3 touch (8) | `onTouchCancel`, `onTouchEnd`, `onTouchMove`, `onTouchStart` and their `Capture` forms | native, as G2 |
| G4 pointer (18) | `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `onPointerOver`, `onPointerOut`, `onGotPointerCapture`, `onLostPointerCapture` with their `Capture` forms; `onPointerEnter`, `onPointerLeave` | native, as G2 |
| G5 scroll (2) | `onScroll`, `onScrollCapture` | native, as G2 |
| G6 wheel (2) | `onWheel`, `onWheelCapture` | native, as G2 |
| G7 animation (6) | `onAnimationStart`, `onAnimationEnd`, `onAnimationIteration` and `Capture` forms | native, as G2 |
| G8 transition (8) | `onTransitionCancel`, `onTransitionEnd`, `onTransitionRun`, `onTransitionStart` and `Capture` forms | native, as G2 |
| Count check | 6 + 20 + 8 + 18 + 2 + 2 + 6 + 8 = 70 per props type | `DisclosureProps` = 70 + `slot` + 9 behavioural/render members (`className`, `id`, `isDisabled`, `onExpandedChange`, `isExpanded`, `defaultExpanded`, `children`, `style`, `render`) = 80. `DisclosurePanelProps` = 70 + 7 labelling members (`id`, `labelElementType`, `label`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`) + 5 (`className`, `role`, `children`, `style`, `render`) = 82. |

### 3.3 Commands, events and readouts

| Surface | Contract |
| --- | --- |
| `expand()`, `collapse()`, `toggle()`, `setExpanded(expanded)` | Handle and element. Each is a request with reason `command`. Uncontrolled: the controller emits `ui-expanded-request`, and, unless cancelled, commits. Controlled: it emits the request and changes nothing until the host assigns the accepted snapshot. Rejected while `disabled`, ignored (no request) when the value already equals the committed one, ignored when the element is not attached. `toggle()` resolves its value when the machine processes it, not when it was called. |
| `expanded` | Readonly boolean on the handle and the element: the committed expansion. `false` when not attached. |
| `update(options)` | Complete snapshot; never emits `ui-expanded-request` and never emits `ui-expanded-change`; a changed controlled `expanded` is applied. |
| `refresh()` | Reconciles ordinary DOM changes: re-reads parts' ids and labelling attributes, re-asserts every owned projection, in N samples `details.open` and reports a difference from the committed state as a `native` observation. Emits nothing else. |
| `destroy()` | Idempotent. Releases owned resources, restores owned writes (section 5.8). Emits nothing. The native `details.open` state is left as it is. |
| `ui-expanded-request` | Cancelable, bubbles, composed, dispatched from the root. `detail: ExpandedRequest`. One per eligible user action, whatever the host then decides. Already registered in `UI_EVENTS`; the registry's doc comment `{value, key?, expanded?, …}` should be tightened to this detail (C-01). |
| `ui-expanded-change` | **New name, C-01.** Non-cancelable, bubbles, composed, dispatched from the root. `detail: ExpandedChange`. Emitted once per accepted **uncontrolled** change, after the machine has committed it and the owned projections, focus recovery and visibility writes are in place. Never emitted by `update()`, by attachment, by a controlled change (the host already holds the value), or by a change that was cancelled. |
| Event order for an uncontrolled user change | `ui-expanded-request` (pre-commit state still visible) → commit → projections → `ui-expanded-change`. A cancelled request produces neither of the later two and, for `find` and `native`, restores the platform state (section 5.4). |
| Event order for a controlled change | `ui-expanded-request` → nothing → the host's `update()` or `.options` assignment → projections. No `ui-expanded-change`. |
| Readouts | The committed expansion is the machine's state, projected as the `expanded` token, `aria-expanded` (C), the panel's visibility and, in N, `details.open`. No `open` or `expanded` attribute is added. |

## 4. Value channels

Expansion is the only value channel. There is no form value, no submission entry of its own, no reset participation and no validity. Content inside the panel is ordinary form content and keeps taking part in its form while collapsed: collapsing does not disable, remove or detach it (retain DOM contents, and DISCLOSURE-001/113 read real `FormData`).

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Expansion | `expanded: boolean`, defined at first attachment. Fixed for the attachment. | `defaultExpanded` / `default-expanded`; in N the authored `open` when neither option is given. Applied once per attachment. | `ui-expanded-request` (cancelable). Uncontrolled: not cancelling proceeds. Controlled: the controller changes nothing and waits. | Controlled: the host assigns `.options` or calls `update()` with a changed `expanded`; that is the only acceptance. No timeout transfers ownership. Uncontrolled: `COMMIT` after an uncancelled request. | A new attachment re-applies `defaultExpanded` unless a preserved value exists (reconnect, C-04). No form reset participates. | none |
| Disabled | `disabled` | `false` | none | n/a | n/a | none. The custom trigger's native `disabled` never submits anything (it is `type="button"`). |
| Presence phase | derived | `idle` | none | derived from the committed expansion and running animations | cleared on a new transition, destroy or disconnect | none |
| Key (identity) | root `data-ui-key` | none | n/a | read when a request or change is built | n/a | none |

Rules that make the channels coexist:

1. **In controlled mode the committed expansion always equals the host's `expanded` once a step has settled.** There is no separate "intent": every way the expansion could differ (a user activation, a command, a find reveal, a native change of `details.open`) is turned into a request, and the controller leaves or restores the platform to the host's value. A host that does not answer leaves the disclosure as it is. This is the source's behaviour (its `beforematch` handler re-applies `hidden`), stated as the rule, and it is also what makes "a stale host snapshot can never contradict native visibility": the native state is brought back to the snapshot, and the host is told through a request that something tried to change it (P-02, C-02).
2. **A request is sent whenever an enabled interaction asks for a value that differs from the committed one.** Two presses before the host answers send two requests, both with the same `value`, because the committed state did not change.
3. **Uncontrolled requests are in-flight for one step.** The host callback or listener runs synchronously inside the effect. Calls it makes (`expand()`, `update()`, …) are queued behind the step. A queued `update()` invalidates the in-flight request (its `COMMIT` is stale and ignored). A cancelled request leaves the state unchanged.
4. **`update()` never changes uncontrolled expansion.** A different `defaultExpanded` in a later snapshot is stored and ignored until the next attachment.
5. **Disabled gates interaction, not ownership.** A disabled disclosure keeps its value (it is not silently collapsed). The controlled host can still change `expanded`; user activation, commands and platform reveals are rejected (P-09).
6. **Presence is not expansion.** `data-ui-transition` is a projection of presence work and never an input to expansion, and an exit in progress does not delay the committed collapse (section 5.5).

## 5. DOM ownership and semantics

### 5.1 Ownership table

"Restore rule" is the shared conditional restore (`life.attr`, `life.style`): on destroy the controller reinstates the original value only if the current value still equals its last write; a later host write is kept.

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root (`ui-disclosure`, or the attach root) | Content, `class`, `id`, `data-ui-key`, the element's attributes (`disabled`, `default-expanded`, `panel-role`, `skip-animation`) | `data-ui-root="disclosure"`; `data-ui-state` (tokens `disabled`, `expanded`); on the element only, `data-ui-ready` (written by `UiElement`) | none | Removed or restored on destroy |
| Trigger, custom (`<button>`) | Content, `id`, `class`, labelling, an authored `type` | `aria-expanded` (`true`/`false`), `aria-controls` (the panel id), `disabled` (only while the option is true), `type="button"` (only when no `type` is authored), `id` (generated only when absent) | Native button activation (`click`) | Conditional restore of every one. Option `disabled` false restores the host's original `disabled` (or removes the controller's). |
| Trigger, native (`<summary>`) | Content, `id`, `class` | `aria-controls`, `aria-disabled="true"` (only while the option is true), `id` (generated only when absent). **Not** `aria-expanded`: the platform already exposes a summary's expansion, and `aria-expanded` is not valid on a summary with no role. | Native toggle (cancelled, see 5.2), Enter/Space on the summary produce `click` | Conditional restore |
| `<details>` (N) | `name`, `class`, authored `open` (read once at attach) | `open` (the controller writes the committed expansion through the `open` attribute) | `open` state, the `toggle` event, the platform's find and fragment opening, `name` exclusivity | **`open` is not restored on destroy.** It is native state, not a borrowed attribute; destroying a controller must not collapse what the user has opened. |
| Panel (both) | Content, `class`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, authored `id`, pre-existing inline `style` | `role` (`panelRole`), `aria-labelledby` (only when the host supplied neither `aria-label` nor `aria-labelledby`), `id` (generated only when absent) | none | Conditional restore. A host-authored `role` is overwritten while attached and restored on destroy (P-08). |
| Panel (C only) | Initial `hidden` and `inert` (authored values are restored on destroy) | `hidden` (`until-found` while collapsed and settled; absent otherwise), `aria-hidden="true"` (while collapsed, from the moment of collapse), `inert` (while exiting only), `data-ui-transition` (`entering`/`exiting`), custom properties `--ui-disclosure-panel-width` and `--ui-disclosure-panel-height` | Browser find-in-page reveal of `until-found` content (`beforematch`) | Conditional restore. An authored `hidden` does not decide the state: the options do (P-17). |
| Elements outside the root | Everything | Nothing. No `inert`, `aria-hidden` or scroll lock outside the panel. | n/a | n/a |

State roles. The panel is `role="group"` (default) or `role="region"`. A `region` is a landmark and needs a name; it is named by its trigger through `aria-labelledby` unless the host labels it. The trigger's accessible name is host content. In C, `aria-expanded` mirrors the committed expansion (and so stays `false` after a refused request).

### 5.2 Activation (trigger press)

The controller attaches the shared press service (`attachPress(trigger, life, {disabled, onActivate})`) to the trigger. The native `click` stays the single activation authority (D-006): pointer, touch, Enter, Space, assistive technology and programmatic `click()` all reach `onActivate`, and a blocked press (disabled) is suppressed by the service (`preventDefault()` and `stopImmediatePropagation()`, no activation). The service also calls `preventDefault()` on a repeated Enter `keydown`, so a held Enter gives one activation (engine fact 2); a held Space already gives one, on keyup.

`onActivate` does two things. For N it calls `originalEvent.preventDefault()` so the platform does not toggle the details itself (engine fact 1): the controller alone decides, which is what lets a controlled host refuse and an uncontrolled host cancel with the native state untouched. It then sends `PRESS` to the machine, which asks for the opposite of the committed expansion with reason `trigger`. For C the click has no default action to cancel.

A custom trigger with no `type` attribute gets `type="button"`, so a disclosure inside a `<form>` never submits it (P-12). An authored `type` is left alone.

Difference from the source (P-04): the source toggles a keyboard press on press start and any other press on press end. Keel toggles on the native click, so Enter acts on keydown and Space on keyup (D-006).

### 5.3 Focus

Focus is native; the controller adds exactly one rule and never moves focus otherwise (expanding never moves or steals focus).

**Recovery.** Before any step that hides the panel (a commit or an applied host value that collapses, in C), or when it observes the platform having collapsed the details (N), the controller checks whether the document's active element is inside the panel. If so it focuses the trigger with `preventScroll`. If the trigger cannot take focus (a custom trigger disabled by the option, which is a native `disabled` button), it blurs the active element instead, so focus is never left inside content that is about to be unrendered (engine facts 8 and 10). A native summary stays focusable while disabled (`aria-disabled`), so for N recovery always lands on the summary. Focus outside the panel is never touched.

In C recovery happens at the moment of collapse, before `aria-hidden`, `inert` and `hidden` are written, and not at the end of an exit animation. In N the platform has already hidden the content when the controller learns of it, but the active element is still the inner one at that point (engine fact 8, measured for script and `name`-group closes), so recovery runs at the `toggle` observation.

**Sequential navigation.** A settled collapsed panel is out of Tab order natively (engine fact 6). While an exit animation is running the panel is still rendered, so the controller writes `inert` for that window; `inert` is removed when the exit completes or the panel re-expands.

### 5.4 Platform-initiated expansion (find in page, fragment navigation, native `open`)

**C: `beforematch`.** While collapsed and settled, the panel carries `hidden="until-found"` and `aria-hidden="true"`. When the browser finds text inside it, or navigates to a fragment inside it, it fires `beforematch` on the panel and then removes `hidden` itself (engine fact 5). The controller listens for `beforematch` on the panel and sends `FIND`, which asks for expansion with reason `find`:

* Accepted (uncontrolled request not cancelled, or a controlled host answering synchronously with `expanded: true`): the panel is expanded: `aria-hidden` removed, `aria-expanded="true"`, size properties updated, `ui-expanded-change` in uncontrolled mode.
* Refused (controlled host not answering, a cancelled uncontrolled request, or `disabled`): the controller re-asserts `hidden="until-found"` from a later task (`scope.task`, engine fact 5), guarded by the machine's generation so a host acceptance that arrived in the meantime wins. A late acceptance after the revert expands normally. The browser has already scrolled; that cannot be undone (limitation, documented).

**N: the platform opens the details.** Find and fragment navigation open a closed `<details>` and fire only `toggle` (engine fact 4); a script writing `details.open`, or a `name` group closing a sibling, does the same. The controller listens for `toggle`, samples `details.open`, and when it differs from the committed expansion sends `NATIVE` (reason `native`, `originalEvent` the toggle event). Acceptance keeps the platform state. Refusal (controlled host not answering, cancelled uncontrolled request, `disabled`) writes the committed state back to `details.open` immediately (a second `toggle` then reports no difference and is ignored). A platform reveal cannot be told apart from a script write in N, so both are `native` (P-02).

**Evidence boundary.** Playwright cannot drive Ctrl+F. Fragment navigation uses the same reveal algorithm and is real browser behaviour but script-initiated. Cases say so and are not claimed as find-in-page evidence (G-01).

### 5.5 Presence (K24)

Presence is the phase between the committed expansion changing and the panel's final state being applied. It exists only in C, only when `skipAnimation` is false, and is owned by its own flat machine (section 6.2). Keel adds no animation. A host animates with CSS or script keyed on `[data-ui-state~="expanded"]` and `[data-ui-transition]`; the controller waits for the animations the browser reports on the panel and its subtree (`getAnimations({subtree: true})`, finite ones, as `waitForAnimations` does by default) and then completes. With no animations (the unstyled suite, reduced motion) completion happens in a later microtask of the same task.

Collapse, in order inside one step: focus recovery; the committed state changes; `aria-expanded="false"`, `aria-hidden="true"`, `inert`, the `expanded` token removed; `data-ui-transition="exiting"`; size properties written (section 5.6); `ui-expanded-change` (uncontrolled); the wait starts. The panel stays rendered, so a CSS exit animation can play, but it is already removed from the accessibility tree and from sequential navigation. When the wait completes for the current generation: `hidden="until-found"`, `inert` and `data-ui-transition` removed.

Expand: `hidden` removed immediately, `aria-hidden` removed, `aria-expanded="true"`, token set, `data-ui-transition="entering"`, size properties; when the wait completes: `data-ui-transition` removed and the size properties go to `auto`. Expanding during an exit cancels that exit's wait; a completion that arrives later for an older generation is ignored.

N has no presence phase: closing a `<details>` unrenders its content at once, so the controller cannot keep it rendered without deferring the `open` attribute, which would make `details.open` contradict the committed state. A host animates a native disclosure with the platform's own `::details-content` and `content-visibility` transitions, which need no controller. This is a stated capability boundary (P-11, C-06).

### 5.6 Functional geometry (style ownership)

Written only on the panel, only in C, only through `life.style`. These are the only style writes of the family; there are no colours, no transforms and no `display` or `height` writes.

| Selector (harness `styleOwnership`) | Properties | Writer | Value |
| --- | --- | --- | --- |
| `[data-ui-part="panel"]` | `--ui-disclosure-panel-width`, `--ui-disclosure-panel-height` (custom properties) | disclosure controller | At attach: `auto` when expanded, `0px` when collapsed. Expanding with presence: the panel's `scrollWidth`/`scrollHeight` in px, then `auto` when the entry completes. Collapsing with presence: the current `scrollWidth`/`scrollHeight` in px, a forced style recalculation, then `0px`; they stay `0px`. `skipAnimation` or no presence: `auto` or `0px` directly. |

Rationale: CSS cannot animate to `height: auto` portably, and the source publishes exactly these two values (`--disclosure-panel-width/height`) for that purpose. They are layout measurements, not appearance. Proposal P-03 (C-03): if the orchestrator rejects them, delete this section's table and the DISCLOSURE-107 cases.

### 5.7 Identity, naming and relationships (K12)

* **Trigger id.** Needed for `aria-labelledby`. A host-supplied non-empty id is kept. Otherwise `generateId(doc, 'disclosure')` produces `ui-disclosure-<n>`, written with `life.attr`, so destroy removes it.
* **Panel id.** Needed for `aria-controls`; same rule.
* **`aria-controls`.** Written on the trigger (C and N) pointing at the panel's id. `refresh()` and the element's `id` observation re-assert it when the host changes the panel id.
* **Labelling.** The panel's accessible name is the trigger's. The controller writes `aria-labelledby=<trigger id>` on the panel only when the panel has neither `aria-label` nor `aria-labelledby` from the host; it observes those two attributes (`observedSubtreeAttributes`). A host `aria-labelledby` or `aria-label` therefore wins, and clearing it makes the controller write its default. Because the name is a reference, it follows later changes to the trigger's text.
* **`aria-describedby` and `aria-details`** are host-owned and never written.

### 5.8 Cleanup and restoration

| Event | Effect on owned writes |
| --- | --- |
| Collapse committed (C) | As section 5.5. The `inert` and `hidden` of the exit window are removed or applied when presence completes. |
| Reattach (structure change) | The old attachment is destroyed (everything below), a new one is created with preserved expansion (C-04). |
| Disconnect | The controller is destroyed; presence work is cancelled; the element preserves an uncontrolled expansion (`preserve()` returns `{defaultExpanded: expanded}`); a controlled disclosure preserves nothing (the host owns the value). Reconnect starts settled: no exit is resumed, an unfinished exit has become a plain collapse. |
| Destroy | Presence waits cancelled, owners stopped, every conditional write restored: trigger and summary attributes, panel `role`, `aria-labelledby`, `hidden`, `aria-hidden`, `inert`, `data-ui-transition`, the size properties, generated ids, root `data-ui-root` and `data-ui-state`. A later host write to any of these is kept. `details.open` is left as it is. No event is emitted. A late `beforematch`, `toggle`, click or animation completion after destroy has no effect. |

## 6. State machines

Three flat owners:

| Owner | Purpose |
| --- | --- |
| **E** `expansion` | Committed expansion, requests, platform observations, disabled gating, focus recovery, the projection of every owned attribute, notifications. One transition authority for everything the disclosure does apart from presence timing. Created by `attachDisclosure`. |
| **P** `presence` | The `entering`/`exiting` phase and its wait for animations, C only. E sends it `ENTER` and `EXIT`; it sends E `PRESENCE_DONE`. Created lazily by `attachDisclosure` in C and absent in N. |
| Element lifecycle | Provided by `base.ts` (`detached`, `waiting`, `attaching`, `ready`, `failed`). Not redefined here. |

Press handling is the shared `press.ts` machine, attached to the trigger through the lifetime. It is not duplicated.

### 6.1 Machine E: `expansion`

States: `collapsed`, `expanded`, `destroyed`. There are no transitional states: in C the commit is a synchronous write, and in N the controller writes `details.open` and the platform's later `toggle` is compared with the state rather than trusted (engine fact 3). The state names the **committed expansion**; presence timing is context.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the complete validated snapshot |
| `controlled` | `options.expanded !== undefined` at first attachment, then fixed |
| `generation` | incremented on every change of committed expansion. Guards `PRESENCE_DONE` and the deferred re-assertion task. |
| `settled` | C only: `true` unless the panel is collapsed and its final `hidden` has not been applied yet (an exit is running). Always `true` in N and with `skipAnimation`. |
| `requestId` | monotonic counter of requests |
| `inFlight` | uncontrolled only: `{id, value, reason}` of the one request whose host callback is running, else `null` |

DOM references (trigger, panel, details, press handle, presence owner, `beforematch` and `toggle` listeners) live in the controller closure, not in the context. They are written only by effects.

Events (plain data only):

| Event | Source |
| --- | --- |
| `UPDATE {options, initial, nativeOpen}` | attach (`initial: true`, with the `details.open` read by the binding, or `null` in C), `update()`, element `.options`/attribute reconciliation |
| `REFRESH` | `refresh()`, element mutation reconciliation |
| `PRESS {event}` | `onActivate` from the press service |
| `COMMAND {kind, value?}` | `expand`, `collapse`, `toggle`, `setExpanded` |
| `FIND {event}` | panel `beforematch` (C) |
| `NATIVE {open, event}` | `toggle` on the details, or the sample taken by `REFRESH`, when `details.open` differs from the committed state (N). `open` is always `details.open` read at that moment, never the event's. |
| `COMMIT {id}` | internal: the uncontrolled request `id` was not cancelled |
| `CANCELLED {id}` | internal: the uncontrolled request `id` was cancelled |
| `REASSERT {generation}` | internal: the deferred (`task`) re-assertion after a refused `find` |
| `PRESENCE_DONE {phase, generation}` | from P |
| `DESTROY` | `destroy()`, element release |

Effects (executed in listed order after the snapshot is committed and projected by the owner's `commit` hook, which writes only non-visibility attributes: `data-ui-state`, `aria-expanded`, `aria-disabled`, trigger `disabled`, `role`, labelling, ids, `type`):

`focusRecover`; `apply` (C: `hidden`, `aria-hidden`, `inert`, size properties; N: `details.open`); `presence(ENTER|EXIT)`; `request` (emit the request; for uncontrolled, then send `COMMIT` or `CANCELLED`); `notify` (emit `ui-expanded-change`, uncontrolled); `reassert(now|task)` (write the committed state back to the platform: N sets `details.open` now; C re-applies `hidden="until-found"` from `scope.task` guarded by `generation`); `release`.

Helper routines used in the table:

* **ASK(v, reason, event)** (the single request routine). If `disabled` → `rejected('disabled')`, and for `find` or `native` also `reassert`. If `v` equals the committed expansion → `ignored('already v')`. Otherwise effect `request` and: uncontrolled → `inFlight = {id, v, reason}`, `requestId + 1`; controlled → no in-flight (the request is a notification and the host answers with `update()`); for `find` and `native` the effect list also contains `reassert` (`task` for `find`, `now` for `native`) so that a platform change the host does not accept is undone. Disposition `accepted`.
* **APPLY(v, notify)**: `expanded = v`, `generation + 1`, `inFlight = null`, `settled = false` only when collapsing in C with presence enabled, else `true`. Effects: `focusRecover` (when `v` is false); `apply`; `presence` (C, presence enabled); `notify` when requested. State becomes `expanded` or `collapsed`.

Transition table. `*` means "either of `collapsed` and `expanded`". Every unlisted state/event pair is `ignored('<event> has no transition in <state>')` by the runtime. "Collapsing" rows apply from `expanded`; "expanding" rows from `collapsed`.

| State | Event | Guard | Next state | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| (attach) | initial `UPDATE` | options valid | `collapsed` or `expanded` | `controlled` set; value from `expanded`, else `defaultExpanded`, else (N) `nativeOpen`, else `false`; `settled = true`; no request, no notify, no presence | `apply`, `project` | accepted |
| (attach) | initial `UPDATE` | options invalid or key empty | (not attached) | none | the attach throws `TypeError` | rejected |
| `*` | `UPDATE` | invalid | same | none | none | rejected |
| `*` | `UPDATE` | control mode differs from `controlled` | same | none | none | rejected (`control mode cannot change during an attachment`) |
| `*` | `UPDATE` | valid, controlled, `options.expanded !== committed` | the new state | options replaced; APPLY(`options.expanded`, no notify) | per APPLY; `project` | accepted |
| `*` | `UPDATE` | valid, otherwise | same | options replaced; `inFlight = null` | `project` | accepted |
| `*` | `PRESS` | `disabled` | same | none | none | rejected (the press service has already suppressed the click) |
| `*` | `PRESS` | otherwise | per ASK | per ASK | per ASK(`!committed`, `trigger`, event) | per ASK |
| `*` | `COMMAND` | `disabled` | same | none | none | rejected |
| `*` | `COMMAND` | resolved value equals committed | same | none | none | ignored('already …') |
| `*` | `COMMAND` | otherwise | per ASK | per ASK | per ASK(value, `command`) | per ASK |
| `collapsed` | `FIND` | any | per ASK | per ASK | per ASK(`true`, `find`, event) | per ASK |
| `expanded` | `FIND` | any | `expanded` | none | none | ignored('already expanded') |
| `*` | `NATIVE` | `open` equals committed | same | none | none | ignored('unchanged; coalesced or self-initiated toggle') |
| `*` | `NATIVE` | `open` differs | per ASK | per ASK | per ASK(`open`, `native`, event) | per ASK. Rejected when disabled; the state stays as committed and the platform is restored by `reassert(now)`. |
| `*` | `COMMIT` | `inFlight` matches `id` | `expanded` or `collapsed` | APPLY(`inFlight.value`, notify) | per APPLY | accepted |
| `*` | `COMMIT` | stale or none | same | none | none | ignored('stale request') |
| `*` | `CANCELLED` | `inFlight` matches `id` | same | `inFlight = null` | `reassert` when the reason was `find` or `native` | accepted |
| `*` | `CANCELLED` | stale or none | same | none | none | ignored('stale request') |
| `collapsed` | `REASSERT` | `generation` matches | `collapsed` | none | `apply` (re-applies `hidden="until-found"` and `aria-hidden`) | accepted |
| `*` | `REASSERT` | stale | same | none | none | ignored('stale generation') |
| `collapsed` | `PRESENCE_DONE` | `phase` `exit`, `generation` matches, `!settled` | `collapsed` | `settled = true` | `apply` (final `hidden`), `project` | accepted |
| `expanded` | `PRESENCE_DONE` | `phase` `enter`, `generation` matches | `expanded` | none | `apply` (size properties to `auto`) | accepted |
| `*` | `PRESENCE_DONE` | stale generation or wrong phase | same | none | none | ignored('stale presence') |
| `*` | `REFRESH` | any | same | none | `project`; `apply` (re-assert every owned write); in N, sample `details.open` and send `NATIVE` when it differs | accepted |
| `*` | `DESTROY` | any | `destroyed` | none | `release` (stop P, cancel waits, restore writes, stop E) | accepted |
| `destroyed` | any | any | `destroyed` | none | none | ignored('destroyed') |

Effect ordering and reentrancy.

1. The owner commits the snapshot, runs `project`, then the step's other effects in the order listed in each row. A host callback or listener invoked by `request` or `notify` that calls `expand()`, `update()`, `.options =` or `destroy()` is queued behind the current step and processed in order after it. It therefore sees the pre-commit state during `ui-expanded-request` and the post-commit, fully projected state during `ui-expanded-change`.
2. For an uncontrolled user change: `PRESS` → ASK → effect `request` (the listener may `preventDefault()`) → the effect sends `COMMIT` or `CANCELLED` → the commit's effects run in the next step.
3. For a collapse: `focusRecover` precedes `apply`, so focus never rests inside content the same step hides. `notify` follows `apply`.
4. Late platform events from an earlier generation are harmless: `toggle` is compared with the state, not trusted, and `REASSERT` and `PRESENCE_DONE` carry the generation. After `DESTROY` the owner is stopped, so late sends are counted by the runtime (`lateCallbacks`) and discarded.
5. Reconnect and reattach always start a fresh E with `settled = true`.

### 6.2 Machine P: `presence` (C only)

States: `idle`, `entering`, `exiting`, `stopped`. Context: `generation` (the E generation of the current phase) and the pending wait. P holds no expansion state.

| State | Event | Guard | Next state | Effects | Disposition |
| --- | --- | --- | --- | --- | --- |
| `idle` | `ENTER {g}` | any | `entering` | `project` (`data-ui-transition="entering"`), `wait(g)` | accepted |
| `idle` | `EXIT {g}` | any | `exiting` | `project` (`exiting`), `wait(g)` | accepted |
| `entering` | `EXIT {g}` | any | `exiting` | cancel the wait, `project`, `wait(g)` | accepted |
| `exiting` | `ENTER {g}` | any | `entering` | cancel the wait, `project`, `wait(g)` | accepted |
| `entering` | `ENTER {g}` | `g` newer | `entering` | cancel the wait, `wait(g)` | accepted |
| `exiting` | `EXIT {g}` | `g` newer | `exiting` | cancel the wait, `wait(g)` | accepted |
| `entering` | `FINISHED {g}` | `g` matches | `idle` | `project` (remove the attribute), send E `PRESENCE_DONE{enter, g}` | accepted |
| `exiting` | `FINISHED {g}` | `g` matches | `idle` | `project` (remove the attribute), send E `PRESENCE_DONE{exit, g}` | accepted |
| `entering` or `exiting` | `FINISHED {g}` | stale | same | none | ignored('stale generation') |
| `idle` | `FINISHED` | any | `idle` | none | ignored |
| `*` | `CANCEL` | any | `idle` | cancel the wait, `project` | accepted |
| `*` | `DESTROY` | any | `stopped` | cancel the wait, remove `data-ui-transition` (conditional), stop | accepted |
| `stopped` | any | any | `stopped` | none | ignored('stopped') |

`wait(g)` is `waitForAnimations(life, panel, () => send FINISHED{g})` from `presence.ts`; the scope owns the wait, so destroying the attachment cancels it. `skipAnimation` means E never sends P `ENTER`/`EXIT`.

### 6.3 Initialisation, option changes, refresh, disconnect and destroy

* **Initialisation.** `attachDisclosure` runs `lifetime(root, 'disclosure')`, resolves the parts (throwing as in section 2.2), validates options, creates E (and P in C), attaches the press service, adds the `beforematch` (C) or `toggle` (N) listener through the lifetime, then sends the initial `UPDATE`. The element's `UiElement` machine drives waiting for parts, `data-ui-ready`, recovery of properties assigned before upgrade and retry after invalid structure (D-025).
* **Option changes.** `update()` sends `UPDATE`. A refused update throws to the `.options` setter and the base restores the last accepted snapshot (D-038).
* **Refresh.** `refresh()` sends `REFRESH`.
* **Disconnect.** `UiElement` calls `preserve(handle, options)` and destroys the handle. Uncontrolled: `{defaultExpanded: handle.expanded}`; controlled: `{}`.
* **Destroy.** Sends `DESTROY` (idempotent). A destroyed handle's `update`, `expand` and the rest do nothing and cannot touch a replacement attachment on the same root (the old handle holds only its own closure and a stopped owner).

### 6.4 Resources

Every listener (`beforematch` or `toggle`, the press service's), the press handle, the presence wait (which is a counted operation), the deferred re-assertion task (counted as a timer through `scope.task`) and both owners go through the lifetime. `expectReleased` must return to baseline after the fixture is removed in every state, including with an exit animation pending and with a refused `find` re-assertion task not yet run.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| `ui-disclosure` | `data-ui-ready` `"true"` or `"false"` | Attached and reconciled, or waiting or invalid | `UiElement` lifecycle machine | none |
| Root | `data-ui-state` tokens `disabled`, `expanded` (canonical order `disabled expanded`; attribute absent when neither) | `expanded`: the committed expansion. `disabled`: the `disabled` option. They can be present together (disabled does not close). The `open` token is **never** written: a disclosure has an expansion relationship, not a surface (shared rules section 10). | `expanded`: E state; `disabled`: E context | `aria-expanded` (C), `details.open` (N), the trigger's disabled state |
| Trigger (C) | `aria-expanded` `"true"`/`"false"`, `aria-controls`, `disabled` | Committed expansion; relationship; option `disabled` | E | the semantic attributes are the counterpart |
| Trigger (N, summary) | `aria-controls`, `aria-disabled="true"` while disabled | Relationship; option `disabled` | E | the platform's expanded state on the summary |
| Panel | `role`, `aria-labelledby` (default), `id` | Group or region and its name | options | ARIA |
| Panel (C) | `aria-hidden="true"` while collapsed; `hidden="until-found"` while collapsed and settled; `inert` while exiting | Out of the accessibility tree and out of sequential navigation | E | `content-visibility: hidden` from the browser for `until-found` |
| Panel (C) | `data-ui-transition` `entering`, `exiting` | Presence phase (registered extension `data-ui-transition`, owned by shared presence) | P | none. Not a state token. |
| Panel (C) | `--ui-disclosure-panel-width`, `--ui-disclosure-panel-height` | Section 5.6 | E | source `--disclosure-panel-width/height` |
| Root | `data-ui-activity`, `data-ui-result` | **Not applicable.** No asynchronous operation belongs to this family. They are never written. | n/a | n/a |
| Root and panel | keyboard focus within | **Not a Keel attribute.** The platform selectors `:has(:focus-visible)` and `:focus-within` replace the source's `data-focus-visible-within`. | the browser | source `data-focus-visible-within` |

The CSS-facing aliases that Keel's existing accordion used (`.ui-accordion`, the native `[open]` attribute on the details) are unchanged. No compatibility alias is created for the source's `data-expanded`, `data-disabled` or `data-focus-visible-within`: Keel's names are the `data-ui-*` forms above.

## 8. Acceptance matrix

One spec file, `tests/browser/disclosure.spec.js`, plain JavaScript, using `componentFile` and `expectReleased` as `verifyReleased`. Entry `/build/elements/disclosure.js`, tags `['ui-disclosure']`, `controlledClock: true` (the deferred re-assertion task and presence microtasks do not need the clock, but a controlled clock keeps the file deterministic; cases that need a frame call `suite.advance(16)`). `styleOwnership` is exactly the table in section 5.6. Direct-attachment cases import `/build/behaviours/disclosure.js` in the page.

Notation. `all` means the three required projects (chromium, firefox, webkit). `[N,C]` in a row means the row generates one case per composition, each title ending `[native]` or `[custom]`; the `Cases` column counts generated cases. `C only` and `N only` rows run in one composition. Brief requirements keep their IDs `DISCLOSURE-001` to `DISCLOSURE-012`; each is expanded below into independently observable cases. New requirements resolved by this contract use `DISCLOSURE-101` upward.

Fixtures (no authored CSS, no `style` attributes, per the browser contract):

* **C fixture**: the custom markup of section 2.2 with a text input (`aria-label="Name"`) and a paragraph in the panel, a heading wrapper, and two plain text inputs before and after the disclosure for focus and Tab-order cases. Collapsed unless the case says otherwise.
* **N fixture**: the native markup of section 2.2 with the same panel content and surrounding inputs.
* Event log: listeners on the `ui-disclosure` for `ui-expanded-request` and `ui-expanded-change` that record `{type, target, detail copy, cancelable, bubbles, composed, defaultPrevented}`. Cases filter on `event.target` when nesting.
* Controlled and option setup uses `suite.mount(markup, initialise)` so `.options` is set before the first connection; update cases assign `.options` or call `update()` inside the case.
* Pointer cases use `pointerPress`/`pointerPressAt` from `tests/browser/support/input.js` (D-047); keyboard is preferred wherever a requirement is not about the pointer. Tab-order cases use text inputs (engine fact 6).
* Exit and entry animations are **simulations**: a long finite Web Animation started by the test script on the panel (`panel.animate(...)`, `animation.finish()` or `cancel()` when the case chooses). No CSS is authored. They prove the waiting mechanism through `getAnimations()`, not a visual transition.
* Find-in-page is **simulated by fragment navigation** (`location.hash = '#id'` to an element inside the panel, with a case-owned cleanup). It exercises the real `beforematch` and details-opening algorithms; Ctrl+F itself cannot be generated (G-01).

Known evidence gaps (recorded, not hidden, and not counted as passing): **G-01** real find-in-page (Ctrl+F or the browser's find bar) cannot be generated as trusted input in Playwright; fragment navigation stands in for it and is labelled as such. **G-02** touch and pen presses need a touch project; the matrix uses mouse and keyboard. **G-03** assistive-technology behaviour (announcements of expanded state, the effect of `aria-hidden` plus `until-found` on real screen readers, landmark navigation for `region`) is manual evidence only; Playwright role and `ariaSnapshot` assertions are not a screen-reader test. **G-04** visual animation (real CSS transitions, `::details-content` transitions, `interpolate-size`) needs authored styles and is outside this unstyled phase; the presence mechanism is proved with script animations. **G-05** `prefers-reduced-motion` is emulated, not a user setting on a physical device. **G-06** physical Safari and iOS behaviour is not established by the WebKit project.

### Matrix

| Requirement ID | Source or rationale | Setup and input | Observable result | Browser projects | Case title | Cases |
| --- | --- | --- | --- | --- | --- | --- |
| DISCLOSURE-001 | Brief 001; K01, K10 | [N,C] Collapsed by default: mount with no options. | C: trigger `aria-expanded="false"`; panel `hidden="until-found"`, `aria-hidden="true"`, not visible, absent from `getByRole`; N: `details.open` false, panel and its input not visible; both: root has no `data-ui-state`, no request or change events fired, `data-ui-ready="true"`. | all | DISCLOSURE-001 collapsed by default exposes collapsed semantics | 2 |
| DISCLOSURE-001 | Brief 001; K10 | [N,C] `default-expanded` attribute. | C: `aria-expanded="true"`, panel visible with no `hidden` or `aria-hidden`; N: `details.open` true, panel visible; both: root `data-ui-state="expanded"`; no request and no change event at attach. | all | DISCLOSURE-001 default-expanded attribute starts expanded | 2 |
| DISCLOSURE-001 | Brief 001; level 2 baseline | Plain `<details><summary>` with content, no element, no scripts. Click, Enter, Space. | Toggles natively each time; no `data-ui-*` attribute appears anywhere; there is no `ui-expanded-request` (the native subset has no protocol and no disabled; recorded boundary). | all | DISCLOSURE-001 declarative details works without the controller | 1 |
| DISCLOSURE-001 | Brief 001; capability boundary (P-11) | N only: collapse and expand with a running panel animation. | The controller never writes `data-ui-transition`, `inert`, `aria-hidden`, `hidden` or the size properties in N, whatever animations run. | all | DISCLOSURE-001 native composition has no presence phase or size properties | 1 |
| DISCLOSURE-001 | Brief 001 (retain contents) | [N,C] Type text into the panel's input, collapse, expand. | The same input node keeps its value and identity; the content was never removed or replaced. | all | DISCLOSURE-001 collapse and expand retain the panel's DOM and values | 2 |
| DISCLOSURE-002 | Brief 002; K07 | [N,C] Uncontrolled; click the trigger twice. | Request 1 `{value:true, key:null, reason:'trigger'}` then change 1 `{value:true, …}`; request 2 `{value:false}` then change 2; at each change the state is already projected (`aria-expanded`/`details.open`, panel visibility); request events are cancelable, bubbling and composed; change events are not cancelable. Exactly two of each. | all | DISCLOSURE-002 uncontrolled toggle sends one request and one change per press | 2 |
| DISCLOSURE-002 | Brief 002 | [N,C] Controlled `expanded:false`; click the trigger. | One request `{value:true}`; no change event; `aria-expanded` stays `false` and N's `details.open` stays false (the platform toggle was cancelled); panel not visible; `data-ui-state` unchanged. Refusal is silence. | all | DISCLOSURE-002 controlled refusal leaves the committed state unchanged | 2 |
| DISCLOSURE-002 | Brief 002 | [N,C] Controlled `expanded:true`; click the trigger. | One request `{value:false}`; stays expanded and visible; no change. | all | DISCLOSURE-002 controlled collapse refusal keeps the disclosure expanded | 2 |
| DISCLOSURE-002 | Brief 002; shared rules section 7 | [N,C] Controlled `false`; the request listener sets `.options = {expanded: event.detail.value}` synchronously. | After the click returns the disclosure is expanded; exactly one request; no change event (the host owns the value). | all | DISCLOSURE-002 controlled acceptance inside the request listener | 2 |
| DISCLOSURE-002 | Brief 002 | [N,C] Controlled `false`; click; `await` a task; then the host assigns `{expanded:true}`. | Stays collapsed until the assignment; then expands with no new request; one request in total. No timeout transfers ownership: waiting through several tasks changes nothing. | all | DISCLOSURE-002 controlled acceptance after the request settles | 2 |
| DISCLOSURE-002 | Brief 002; host owns the value | [N,C] Controlled; the host assigns `{expanded:true}` then `{expanded:false}` with no user input. | Each assignment applies synchronously (visible after the setter returns); no request, no change event. | all | DISCLOSURE-002 host updates apply without requests or change events | 2 |
| DISCLOSURE-002 | Shared rules section 7 | [N,C] Controlled `false`; the listener calls `event.preventDefault()` and does nothing else; then the host assigns `{expanded:true}`. | `preventDefault()` does not replace the ownership protocol: still collapsed after the click; expands on the host's assignment. | all | DISCLOSURE-002 preventDefault does not change controlled ownership | 2 |
| DISCLOSURE-002 | Brief 002 | [N,C] Uncontrolled collapsed; `update({defaultExpanded:true})`. | No change of state, no events; the stored snapshot keeps `defaultExpanded` but it applies only to the next attachment. | all | DISCLOSURE-002 update never changes uncontrolled expansion | 2 |
| DISCLOSURE-002 | Brief 002 | [N,C] Controlled `expanded:true` at mount. | Starts expanded; no request and no change event at attach. | all | DISCLOSURE-002 controlled initial expanded value | 2 |
| DISCLOSURE-002 | Source `useControlledState`; brief 002 | C only: `expanded:false` together with `defaultExpanded:true`. | Controlled wins: collapsed. | all | DISCLOSURE-002 controlled value takes precedence over defaultExpanded | 1 |
| DISCLOSURE-003 | Brief 003; K01, K02 | [N,C] Focus the trigger; press Enter. | One request `{reason:'trigger'}` and the state toggles once. | all | DISCLOSURE-003 Enter toggles once | 2 |
| DISCLOSURE-003 | Brief 003; D-006 | [N,C] Focus the trigger; press Space. | One request; toggles once (activation on key up). | all | DISCLOSURE-003 Space toggles once | 2 |
| DISCLOSURE-003 | Brief 003; D-047 | [N,C] `pointerPress` on the trigger (mouse down and up). | One request; toggles once. (WebKit does not focus a button on mouse click, D-017: assert no focus.) | all | DISCLOSURE-003 pointer press toggles once | 2 |
| DISCLOSURE-003 | Engine fact 2; `press.ts` | [N,C] Focus the trigger; `keyboard.down('Enter')` three times (a held key), then `up`. | One request, one toggle. | all | DISCLOSURE-003 held Enter does not repeat the toggle | 2 |
| DISCLOSURE-003 | Engine fact 2 | [N,C] `keyboard.down('Space')` twice, then `up`. | One request, one toggle. | all | DISCLOSURE-003 held Space does not repeat the toggle | 2 |
| DISCLOSURE-003 | Brief 003 | [N,C] Click the trigger with Shift held. | One request, one toggle (a modifier does not change activation). | all | DISCLOSURE-003 a modified click toggles once | 2 |
| DISCLOSURE-003 | Brief 003 | [N,C] Click the panel's input and paragraph. | No request; state unchanged. | all | DISCLOSURE-003 pressing panel content does not toggle | 2 |
| DISCLOSURE-003 | Source (no keyboard rules beyond press) | [N,C] On the focused trigger press Escape, ArrowDown, ArrowUp, Home, End. | No request; state unchanged (a disclosure has no composite key handling). | all | DISCLOSURE-003 keys other than Enter and Space do nothing | 2 |
| DISCLOSURE-003 | Brief 003; K01 virtual activation | [N,C] `trigger.click()` from script (assistive-technology style activation). | One request with `originalEvent.detail === 0`; toggles once. | all | DISCLOSURE-003 programmatic click toggles once | 2 |
| DISCLOSURE-003 | Brief 003; press cancellation | [N,C] Mouse down on the trigger, move off it, release elsewhere. | No click, no request, state unchanged. | all | DISCLOSURE-003 a press released off the trigger does not toggle | 2 |
| DISCLOSURE-004 | Brief 004 | [N,C] Collapsed, `disabled`. C: assert the trigger is natively `disabled` and call `trigger.click()`; N: click and press Enter and Space on the summary. | No request, no change, state stays collapsed, panel not visible. N: the summary carries `aria-disabled="true"` and the platform did not toggle. | all | DISCLOSURE-004 disabled collapsed ignores activation | 2 |
| DISCLOSURE-004 | Brief 004 | [N,C] Expanded, `disabled`; same inputs. | No request, state stays expanded, panel content still visible and retained. | all | DISCLOSURE-004 disabled expanded ignores activation | 2 |
| DISCLOSURE-004 | Brief 004 | [N,C] Expanded and enabled; `update({disabled:true})`. | Stays expanded (not silently collapsed); `data-ui-state="disabled expanded"`; no change event, no request. | all | DISCLOSURE-004 disabling an open disclosure does not close it | 2 |
| DISCLOSURE-004 | Brief 004; restore rule | [N,C] Disable then re-enable; the host had authored `disabled` (C) or `aria-disabled="false"` (N) before attach. | While disabled: the option's attribute; after re-enabling: the host's original value is back; activation works again. | all | DISCLOSURE-004 enabling restores the trigger's authored attributes | 2 |
| DISCLOSURE-004 | Brief 004; section 3.3 | [N,C] Disabled; `expand()`, `collapse()`, `toggle()`, `setExpanded(true)`. | All rejected: no request, no change, state unchanged. | all | DISCLOSURE-004 commands are rejected while disabled | 2 |
| DISCLOSURE-004 | P-09; section 4 rule 5 | [N,C] Controlled and disabled; the host assigns `{expanded:true, disabled:true}` then `{expanded:false, disabled:true}`. | Each host value applies (disabled does not gate the value channel). | all | DISCLOSURE-004 disabled does not gate the host's value channel | 2 |
| DISCLOSURE-004 | Engine fact 10 | [N,C] Disabled; try to focus the trigger. | C: the disabled button is not focusable; N: the summary stays focusable (`aria-disabled`). | all | DISCLOSURE-004 disabled summary stays focusable and disabled button does not | 2 |
| DISCLOSURE-004 | Shared rules section 6 | C only: `disabled="false"` attribute on the element. | Still disabled (presence semantics); removing the attribute enables it. | all | DISCLOSURE-004 disabled attribute uses presence semantics | 1 |
| DISCLOSURE-004 | Shared rules section 9 (disabled fieldset) | C only: the disclosure inside `<fieldset disabled>`; `trigger.click()` and keyboard attempt. | The platform disables the custom button, so no request and no toggle. Boundary recorded: the `disabled` token reflects the option only, so it is absent. | all | DISCLOSURE-004 a disabled fieldset natively blocks the custom trigger | 1 |
| DISCLOSURE-004 | Shared rules section 9 | N only: the native disclosure inside `<fieldset disabled>`. | A summary is not a form control: it still toggles, one request, no token. (Recorded: a native composition needs the `disabled` option to be disabled.) | all | DISCLOSURE-004 a disabled fieldset does not disable a summary | 1 |
| DISCLOSURE-005 | Brief 005; engine fact 8 | [N,C] Expanded; focus the panel's input; the controlled host assigns `{expanded:false}`. | Immediately after the setter returns `document.activeElement` is the trigger (never the input, never `body`); the panel then becomes hidden. | all | DISCLOSURE-005 collapsing moves focus from the panel to the trigger first | 2 |
| DISCLOSURE-005 | Brief 005 | [N,C] Expanded; focus the trigger; press Enter to collapse. | Focus stays on the trigger throughout. | all | DISCLOSURE-005 keyboard collapse keeps focus on the trigger | 2 |
| DISCLOSURE-005 | Brief 005 | [N,C] Expanded; focus the panel's input; call `collapse()`. | Focus is on the trigger after the call; one request (`command`) and one change. | all | DISCLOSURE-005 collapse command recovers focus | 2 |
| DISCLOSURE-005 | Engine facts 8, 10 | [N,C] Expanded and `disabled`; focus the panel's input; the host assigns `{expanded:false}`. C: the disabled button cannot take focus, so focus is on `body` and not in hidden content; N: the summary is focusable, so focus is on the summary. | `document.activeElement` is never inside the collapsed panel. | all | DISCLOSURE-005 recovery falls back when the trigger cannot take focus | 2 |
| DISCLOSURE-005 | Brief 005; nesting | [N,C] A nested enhanced disclosure inside the outer panel, expanded, with focus on the inner trigger; the outer collapses. | Focus is on the outer trigger; the inner disclosure keeps its own state and request counts are unchanged. | all | DISCLOSURE-005 focus inside a nested disclosure returns to the outer trigger | 2 |
| DISCLOSURE-005 | Brief 005 | [N,C] Focus the outside input after the disclosure; collapse the expanded disclosure. | Focus does not move. | all | DISCLOSURE-005 collapsing leaves focus outside the panel alone | 2 |
| DISCLOSURE-005 | Brief 005; K24 | C only: expanded, focus in the panel, a running panel animation; collapse. | Focus is on the trigger at the collapse, before the animation finishes; `inert` is set while exiting. | all | DISCLOSURE-005 focus recovery precedes the exit animation | 1 |
| DISCLOSURE-005 | Brief 005; engine fact 6 | [N,C] Collapsed: Tab from the input before the disclosure. | The next stop is the trigger, then the input after the disclosure; no panel content is reached (also while the panel is exiting: `inert`). | all | DISCLOSURE-005 collapsed content is not in sequential navigation | 2 |
| DISCLOSURE-005 | Brief 005 | [N,C] Collapse then expand; Tab from the trigger. | After expanding the panel's input is the next Tab stop again. | all | DISCLOSURE-005 re-expanded content is reachable again | 2 |
| DISCLOSURE-006 | Brief 006; source `panelProps` | [N,C] Expanded; query `getByRole('group', {name:'Shipping details'})`. | One group named by its trigger; C: `aria-labelledby` equals the trigger id. | all | DISCLOSURE-006 group panel is named by its trigger | 2 |
| DISCLOSURE-006 | Brief 006 | [N,C] `panel-role="region"`, expanded. | `getByRole('region', {name})` finds the panel; `role="region"`; a group query does not. | all | DISCLOSURE-006 region panel is a named region | 2 |
| DISCLOSURE-006 | Brief 006; P-07 | [N,C] The host supplies `aria-label="Other"` on the panel. | The panel's name is "Other"; the controller wrote no `aria-labelledby`. | all | DISCLOSURE-006 host aria-label wins over the trigger name | 2 |
| DISCLOSURE-006 | Brief 006 | [N,C] The host supplies `aria-labelledby` pointing at another element. | That element names the panel; the controller wrote nothing; removing the host attribute makes the controller write its default. | all | DISCLOSURE-006 host aria-labelledby wins and its removal restores the default | 2 |
| DISCLOSURE-006 | Brief 006 | [N,C] Collapsed; `getByRole('group')`, `getByRole('region')`. | Neither is found while collapsed (C: `aria-hidden`; N: unrendered). | all | DISCLOSURE-006 collapsed panel is absent from the accessibility tree | 2 |
| DISCLOSURE-006 | Audit "nested headings" | C only: two disclosures nested, outer trigger in an `<h3>`, inner trigger in an `<h4>`. | `getByRole('heading', {level:3})` contains the outer trigger and level 4 the inner; each panel is named by its own trigger. | all | DISCLOSURE-006 nested headings keep distinct trigger and panel names | 1 |
| DISCLOSURE-006 | Brief 006 | C only: change the trigger's text while attached. | The panel's accessible name follows (it is a reference, not a copy). | all | DISCLOSURE-006 panel name follows the trigger's text | 1 |
| DISCLOSURE-007 | Brief 007; K28 | N only, uncontrolled: `details.open = true` from script, then wait for `toggle`. | One request `{reason:'native', value:true, originalEvent: toggle}`; accepted; one change; tokens and `aria-controls` consistent. | all | DISCLOSURE-007 native open is observed as a native request | 1 |
| DISCLOSURE-007 | Brief 007; contract rule 1 | N only, controlled `false`: script opens the details. | One request `native`; the controller writes `open=false` back at once; the second `toggle` is ignored (no second request); stays collapsed. | all | DISCLOSURE-007 native change refused by a controlled host is reverted | 1 |
| DISCLOSURE-007 | Brief 007 | N only, controlled `false`: script opens the details and the listener assigns `{expanded:true}`. | Stays open; one request; the later `toggle` reports no difference. | all | DISCLOSURE-007 native change accepted by a controlled host stays | 1 |
| DISCLOSURE-007 | Engine fact 3 | N only: `details.open = true; details.open = false;` in one task. | No request and no change event (the sample equals the state). | all | DISCLOSURE-007 coalesced native toggles produce nothing | 1 |
| DISCLOSURE-007 | Brief 007 | N only, uncontrolled: script opens the details; the request listener calls `preventDefault()`. | The controller restores `open=false`; no change event; state collapsed. | all | DISCLOSURE-007 cancelled native open is reverted | 1 |
| DISCLOSURE-007 | Brief 007; stale host snapshot | N only, controlled: host sets `expanded:true` then `expanded:false` in one task (before the `toggle` for the first write fires). | Final state collapsed; the late `toggle` samples `open=false` equal to the state; no request. | all | DISCLOSURE-007 a late toggle after host updates raises no request | 1 |
| DISCLOSURE-007 | Brief 007 | [N,C] Controlled; ten rapid alternating assignments ending on `true`, then ending on `false`. | Each applies; final state equals the last value; no requests or change events; panel and tokens agree. | all | DISCLOSURE-007 rapid host updates resolve to the newest value | 2 |
| DISCLOSURE-007 | Brief 007; K24 | C only: expanded; a long panel animation; collapse (exit pending); expand again; then `finish()` the first animation. | Expanded, `hidden` never applied, `data-ui-transition` is `entering` then removed; the old exit completion is ignored. | all | DISCLOSURE-007 rapid reopen ignores the stale exit completion | 1 |
| DISCLOSURE-007 | Brief 007; K24 | C only: collapse (animation A pending), expand, collapse again (animation B), finish A then B. | After A: still `exiting`, not hidden; after B: `hidden="until-found"`, `inert` and `data-ui-transition` removed. | all | DISCLOSURE-007 only the newest exit completion hides the panel | 1 |
| DISCLOSURE-007 | Both competing orders | [N,C] Controlled; the user's click raises a request for `true`; then (order 1) the host assigns `{expanded:true}`, (order 2) the host assigns `{expanded:false, disabled:true}`. | Order 1: expanded. Order 2: stays collapsed, disabled, no later effect of the old request. | all | DISCLOSURE-007 a request answered with either value resolves to the host's value | 2 |
| DISCLOSURE-007 | Shared rules section 7 | C only: assign an identical `.options` snapshot three times and call `refresh()`. | No events, no attribute churn that changes values, state unchanged. | all | DISCLOSURE-007 identical snapshots and refresh emit nothing | 1 |
| DISCLOSURE-007 | Shared rules section 4 (reentrancy) | C only, uncontrolled: the request listener calls `collapse()` (value already `false`) and `expand()`. | The listener acts on its first request only. The calls queue behind the step and see the pre-commit (collapsed) state: `collapse()` is ignored (already collapsed); `expand()` raises a second request (`reason:'command'`), which replaces the first in-flight request, so the first request's commit is stale and ignored. Final: expanded once, two requests recorded in order (`trigger`, `command`), exactly one change event (`reason:'command'`). | all | DISCLOSURE-007 reentrant commands from a request listener are queued | 1 |
| DISCLOSURE-008 | Brief 008; section 5.8 | [N,C] Expanded (uncontrolled, user-opened); replace the panel element with a new `[data-ui-part="panel"]` carrying content. | `data-ui-ready` returns to `true`; the new panel is projected (role, id, `aria-labelledby`, `aria-controls` updated); the old panel's controller writes were restored; still expanded (preserved, C-04). | all | DISCLOSURE-008 replacing the panel reattaches and preserves expansion | 2 |
| DISCLOSURE-008 | Brief 008 | [N,C] Replace the trigger element. | The new trigger is wired; the old trigger (kept in the document) has its `aria-expanded`/`aria-controls`/`disabled`/`aria-disabled` restored and a click on it raises no request. | all | DISCLOSURE-008 replacing the trigger rewires activation | 2 |
| DISCLOSURE-008 | Brief 008; K24 | C only: collapse with an animation pending, then replace the panel. | The old exit wait is cancelled; finishing the animation later writes nothing to the old panel; the new panel is collapsed and settled. | all | DISCLOSURE-008 replacing the panel during an exit cancels the stale wait | 1 |
| DISCLOSURE-008 | Brief 008; shared rules section 6 | [N,C] Remove the panel, then add a new one later. | After removal `data-ui-ready="false"` and no error; old writes restored; after re-adding `data-ui-ready="true"` and the disclosure works. | all | DISCLOSURE-008 a removed panel waits and a new one reattaches | 2 |
| DISCLOSURE-008 | Brief 008; K28 | [N,C] Uncontrolled expanded; move the element (remove then insert it elsewhere). | Reconnect preserves the committed expansion (expanded) and clears transient state; no request or change event. | all | DISCLOSURE-008 reconnect preserves uncontrolled expansion | 2 |
| DISCLOSURE-008 | Brief 008 | C only: controlled `true`; move the element while the host's value is `false` by the time of reconnect. | The reconnected disclosure follows the host's current snapshot (`false`), not the old state. | all | DISCLOSURE-008 reconnect of a controlled disclosure follows the host | 1 |
| DISCLOSURE-008 | Brief 008; K24 | C only: collapse with an animation pending, then move the element. | After reconnect the panel is collapsed and settled (`hidden="until-found"`, no `inert`, no `data-ui-transition`); finishing the old animation changes nothing. | all | DISCLOSURE-008 reconnect during an exit applies a plain collapse | 1 |
| DISCLOSURE-008 | Shared rules section 5 | C only: replace the panel's children, not the panel. | No reattach (`data-ui-ready` stays true); the panel keeps its writes; focus inside the old content that disappeared is recoverable (the trigger can be focused and used). | all | DISCLOSURE-008 replacing panel content does not reattach | 1 |
| DISCLOSURE-009 | Brief 009; K28 | [N,C] Reserved tag subclassing the production class: assign `.options = {expanded:true}` before registering (upgrade). | The property is recovered, the disclosure attaches controlled and expanded, no request. | all | DISCLOSURE-009 controlled options assigned before upgrade are recovered | 2 |
| DISCLOSURE-009 | Brief 009 | C only: reserved tag, `.options = {defaultExpanded:true, disabled:true}` before upgrade. | Attaches expanded and disabled. | all | DISCLOSURE-009 uncontrolled options assigned before upgrade are recovered | 1 |
| DISCLOSURE-009 | Brief 009 | [N,C] Mount with the panel missing; add it later. | While missing: `data-ui-ready="false"`, no error, the present trigger is untouched and usable natively; after adding: ready, initial state applied, one projection. | all | DISCLOSURE-009 a late panel is waited for | 2 |
| DISCLOSURE-009 | Brief 009 | C only: mount with the trigger missing; add it later. | As above. | all | DISCLOSURE-009 a late trigger is waited for | 1 |
| DISCLOSURE-009 | Shared rules section 5; K07 | [N,C] `.options = {disabled:true, panelRole:'region', skipAnimation:true}` then `.options = {}`. | Every omitted field reverts: enabled, role `group`, presence on; uncontrolled stays uncontrolled. | all | DISCLOSURE-009 a complete options replacement reverts omitted fields | 2 |
| DISCLOSURE-009 | Shared rules section 6 | C only: explicit `.options.defaultExpanded:false` with attribute `default-expanded`. | Explicit option wins at first attachment. | all | DISCLOSURE-009 an explicit option takes precedence over its attribute | 1 |
| DISCLOSURE-009 | Shared rules section 6 | C only: add and remove the `disabled` attribute after attach. | The attribute updates the option through the same owner; removal reverts to the explicit option or the default. | all | DISCLOSURE-009 a later attribute change updates its option | 1 |
| DISCLOSURE-009 | Shared rules section 6 | C only: set `panel-role="region"` then remove it. | Role follows (`region`, then `group`). | all | DISCLOSURE-009 attribute-driven panel role follows changes | 1 |
| DISCLOSURE-009 | Shared rules section 4 | [N,C] `.options = {...}` and `setAttribute('disabled','')` observed in the same synchronous turn. | The projection is complete when the setter or attribute change returns (no await). | all | DISCLOSURE-009 reconciliation is synchronous | 2 |
| DISCLOSURE-009 | Brief 009 | C only: a sequence of option assignments, `refresh()`, attribute changes and DOM mutations (no user input). | No `ui-expanded-request` is emitted at any point. | all | DISCLOSURE-009 reconciliation never emits user requests | 1 |
| DISCLOSURE-009 | Shared rules section 6 | Importing the module twice returns the same class; `customElements.define('ui-disclosure', Other)` throws; `register` of the same class is a no-op. | Single registration; the conflicting definition fails clearly. | all | DISCLOSURE-009 registration is idempotent and conflicts fail | 1 |
| DISCLOSURE-010 | Brief 010; shared rules section 5 | `attachDisclosure(root)` twice on the same root. | The second throws `disclosure is already attached`; the first keeps working. | all | DISCLOSURE-010 duplicate direct attachment is rejected | 1 |
| DISCLOSURE-010 | Brief 010 | Destroy a handle; call its `update`, `expand`, `refresh`, `destroy` again. | All are no-ops; no error; no events; idempotent destroy. | all | DISCLOSURE-010 a destroyed handle is inert and destroy is idempotent | 1 |
| DISCLOSURE-010 | Brief 010 | Destroy, attach a new handle on the same root, then use the old handle (`expand`, `update({disabled:true})`). | The new attachment's state, attributes and listeners are unaffected. | all | DISCLOSURE-010 an obsolete handle cannot touch its replacement | 1 |
| DISCLOSURE-010 | Brief 010; D-038 | [N,C] Controlled; a request is pending (host never answered); remove then re-insert the element with the host snapshot unchanged. | No stale request or accepted value carries over; the new attachment shows the host's snapshot. | all | DISCLOSURE-010 a pending request does not survive reconnect | 2 |
| DISCLOSURE-010 | Black-box leak regression; K24 | C only: mount, collapse with a panel animation pending, then replace the fixture; afterwards finish the old animation and mount a new disclosure with the same ids and key. | `expectReleased` baseline; the finished animation, the old key and ids deliver nothing to the new instance (no events, no `hidden`/`inert` write); no late callback reaches the new instance. | all | DISCLOSURE-010 removal during an exit leaves no effect on a replacement | 1 |
| DISCLOSURE-010 | Black-box leak regression | C only: a refused `find` leaves the deferred re-assertion task queued (trigger the fragment, remove the fixture before the task runs, then mount a replacement with the same ids). | Baseline reached; the old task writes nothing to the replacement's panel. | all | DISCLOSURE-010 a pending re-assertion task does not outlive removal | 1 |
| DISCLOSURE-010 | Shared rules section 5 (document adoption) | C only: adopt a connected `ui-disclosure` into an iframe document (`iframe.contentDocument.adoptNode` plus append), then collapse and expand in it. | Old-document resources are released at disconnect and re-acquired; the disclosure works in the new document; baseline after removal. | all | DISCLOSURE-010 adoption into another document releases and reacquires resources | 1 |
| DISCLOSURE-011 | Brief 011 | [N,C] Two sibling disclosures with keys `a` and `b`; toggle `a`. | `b` is unchanged; the request and change targets are `a` with `key:'a'`; ids are unique; each trigger controls its own panel. | all | DISCLOSURE-011 sibling disclosures are isolated | 2 |
| DISCLOSURE-011 | Brief 011; nested boundary | [N,C] A disclosure nested inside the other's panel (same composition); toggle the inner one, then the outer. | The outer claimed only its own trigger and panel; the inner toggle changes only the inner; its events bubble to the outer root with `target` the inner element and the inner key; collapsing the outer hides the inner without changing the inner's committed value. | all | DISCLOSURE-011 a nested disclosure keeps its own parts and events | 2 |
| DISCLOSURE-011 | Brief 011 | A native-composition disclosure nested in a custom one (and each way round): toggle both. | Compositions do not interfere. | all | DISCLOSURE-011 mixed compositions nest independently | 1 |
| DISCLOSURE-011 | Brief 011; ownership | An unenhanced native `<details>` inside an enhanced panel; toggle it. | It toggles natively; no `data-ui-*` attribute or request appears from it; the outer is untouched. | all | DISCLOSURE-011 a plain details nested in a panel is host content | 1 |
| DISCLOSURE-011 | Brief 011; restore rule | Direct attach on a C root; before destroy the host rewrites the panel's `role` and adds its own `aria-label`; destroy. | The host's later `role` and `aria-label` are kept; unchanged writes (`aria-controls`, generated ids, `aria-expanded`, `data-ui-root`, `data-ui-state`) are removed. | all | DISCLOSURE-011 destroy keeps later host writes and removes unchanged ones | 1 |
| DISCLOSURE-011 | Brief 011; original values | [N,C] Authored `id`, `type`, `aria-controls`, a pre-existing `hidden` (C) and `role="note"` on the panel; attach then destroy. | Original values are back after destroy, except `details.open`, which keeps the state the user left (N). | all | DISCLOSURE-011 destroy restores authored values | 2 |
| DISCLOSURE-011 | Brief 011 | C only: host writes `--ui-disclosure-panel-height` itself after attach, then destroy. | The host value is kept; unchanged properties are removed. | all | DISCLOSURE-011 size properties restore conditionally | 1 |
| DISCLOSURE-011 | Section 5.1 (`open` not restored) | N only: user opens the details, destroy the handle. | `details.open` is still true. | all | DISCLOSURE-011 destroy does not collapse a native details | 1 |
| DISCLOSURE-012 | Brief 012 | Four scenario functions: S1 uncontrolled toggle (C), S2 controlled refusal (N), S3 collapse with an exit animation pending, removed unfinished (C), S4 nested disclosures with a refused fragment reveal pending (C). Each is its own case that mounts, acts, unmounts and asserts `expectReleased`. Pass 1 runs S1 to S4; pass 2 repeats S1 to S4 on the same page; pass 3 runs S4, S3, S2, S1. | Each case returns to the recorded baseline; results do not depend on order or on the preceding case. | all | DISCLOSURE-012 scenario Sx pass n returns to baseline | 12 |
| DISCLOSURE-101 | Level 3; P-15 | [N] Authored `<details open>` with no options. | Expanded; `data-ui-state="expanded"`; no request or change at attach. | all | DISCLOSURE-101 native open attribute is adopted as the default | 1 |
| DISCLOSURE-101 | P-15 | N only: `<details open>` with `defaultExpanded:false`; and `<details open>` with controlled `expanded:false`. | Collapsed in both (options win over the authored attribute). | all | DISCLOSURE-101 options take precedence over the authored open attribute | 2 |
| DISCLOSURE-101 | Engine fact 1; section 5.2 | N only: click the summary once. | Exactly one `toggle` event reaches the details (the platform's own toggle is cancelled and the controller writes `open` once) and one request/change pair. | all | DISCLOSURE-101 the controller toggles the native details exactly once | 1 |
| DISCLOSURE-101 | Section 2.2 | N only: `attachDisclosure(details, …)` with the `<details>` itself as root. | Attaches; `data-ui-root` and `data-ui-state` are written on the details; works as the wrapped form. | all | DISCLOSURE-101 the details element can be the attach root | 1 |
| DISCLOSURE-102 | Section 4 rule 2 | [N,C] Controlled `false`; click the trigger twice before the host answers. | Two requests, both `value:true`; still collapsed. | all | DISCLOSURE-102 repeated presses send repeated requests for the same value | 2 |
| DISCLOSURE-102 | Section 3.3 | C only: request event shape. | `detail` has exactly `value` (boolean), `key` (string or null), `reason` (a member of `EXPANDED_REASONS`) and `originalEvent` (click); the event is cancelable, bubbles and is composed (observable from a listener on a shadow-host ancestor); `reason` is `command` with no `originalEvent` for `expand()`. | all | DISCLOSURE-102 request detail and event flags | 1 |
| DISCLOSURE-103 | Brief 002; shared rules section 7 | [N,C] Uncontrolled; `preventDefault()` in the request listener. | State stays collapsed (C: `hidden` kept; N: details closed, platform toggle cancelled); no change event; the next click (listener removed) opens normally. | all | DISCLOSURE-103 a cancelled uncontrolled request leaves the state unchanged | 2 |
| DISCLOSURE-103 | Section 3.3 | C only: an ancestor listener cancels. | Bubbling delivers the request to the ancestor; its `preventDefault()` cancels. | all | DISCLOSURE-103 an ancestor can cancel the request | 1 |
| DISCLOSURE-104 | K12; section 5.7 | C only: host ids on trigger and panel. | `aria-controls` equals the panel id; `aria-expanded` follows the state; panel `aria-labelledby` equals the trigger id; host ids unchanged. | all | DISCLOSURE-104 trigger relationships use host ids | 1 |
| DISCLOSURE-104 | K12; D-024 | [N,C] No ids authored. | Generated ids `ui-disclosure-<n>` on trigger and panel, unique in the document, referenced consistently; N writes no `aria-expanded` on the summary. | all | DISCLOSURE-104 missing ids are generated | 2 |
| DISCLOSURE-104 | D-024 | Direct attach and destroy with no authored ids. | Generated ids are removed; an id the host added afterwards is kept. | all | DISCLOSURE-104 generated ids are removed on destroy | 1 |
| DISCLOSURE-104 | Section 5.7 | C only: the host changes the panel's `id` while attached. | `aria-controls` follows after reconciliation (element observation or `refresh()`). | all | DISCLOSURE-104 a changed panel id updates aria-controls | 1 |
| DISCLOSURE-105 | Section 5.4; engine fact 5 | C only, uncontrolled: fragment navigation to a text node inside the collapsed panel. | One request `{reason:'find', originalEvent: beforematch}`; accepted; `hidden` and `aria-hidden` gone, `aria-expanded="true"`, one change; content visible. | all | DISCLOSURE-105 a platform reveal of a collapsed custom panel expands it | 1 |
| DISCLOSURE-105 | Section 5.4 | C only, uncontrolled: the request listener cancels. | After a later task `hidden="until-found"` and `aria-hidden="true"` are back; collapsed; no change event. | all | DISCLOSURE-105 a cancelled reveal is re-hidden | 1 |
| DISCLOSURE-105 | Section 5.4; C-02 | C only, controlled `false`: no answer. | One request; re-hidden after the task; `aria-expanded` stays `false`. | all | DISCLOSURE-105 a refused reveal is re-hidden | 1 |
| DISCLOSURE-105 | Section 5.4 | C only, controlled `false`: the listener assigns `{expanded:true}` synchronously. | Stays expanded; the deferred re-assertion does not re-hide. | all | DISCLOSURE-105 a reveal accepted synchronously stays expanded | 1 |
| DISCLOSURE-105 | Section 5.4; P-09 | C only, `disabled`: fragment navigation into the collapsed panel. | No request; re-hidden after the task; state collapsed. | all | DISCLOSURE-105 a reveal of a disabled disclosure is rejected | 1 |
| DISCLOSURE-105 | Section 5.4 | C only: cancel once (re-hidden), then fragment-navigate again with the request accepted. | The second reveal works: `until-found` was restored and the panel is found again. | all | DISCLOSURE-105 a panel can be revealed again after a refusal | 1 |
| DISCLOSURE-105 | Engine fact 4; C-02 | N only, uncontrolled: fragment navigation into the closed details. | One request `native` (originalEvent the toggle event); accepted; one change; tokens updated. | all | DISCLOSURE-105 a platform reveal of a closed details is observed | 1 |
| DISCLOSURE-105 | Engine fact 4; C-02 | N only, controlled `false`: no answer. | One request; the controller closes the details again; stays collapsed. | all | DISCLOSURE-105 a refused details reveal is closed again | 1 |
| DISCLOSURE-105 | P-09 | N only, `disabled`: fragment navigation. | No request; the details is closed again. | all | DISCLOSURE-105 a details reveal of a disabled disclosure is reverted | 1 |
| DISCLOSURE-106 | Brief K24; section 5.5 | C only: expanded, start a long finite panel animation, then collapse. | Immediately: `aria-expanded="false"`, `aria-hidden="true"`, `inert`, `data-ui-transition="exiting"`, no `expanded` token, panel still rendered and not yet `hidden`; after `animation.finish()`: `hidden="until-found"`, `inert` and `data-ui-transition` removed. | all | DISCLOSURE-106 exit waits for a running animation and keeps the panel accessible-hidden | 1 |
| DISCLOSURE-106 | Section 5.5 | C only: collapse with no animation. | After awaiting a microtask the panel is `hidden="until-found"`; no `exiting` remains. | all | DISCLOSURE-106 exit completes without animations | 1 |
| DISCLOSURE-106 | Section 5.5 | C only: collapsed, start an animation, expand. | `data-ui-transition="entering"` while it runs; `aria-expanded="true"` and visible immediately; removed when finished. | all | DISCLOSURE-106 entry projects the entering phase | 1 |
| DISCLOSURE-106 | `skipAnimation` | C only, `skip-animation`: collapse and expand with a running animation. | A `MutationObserver` on the panel never sees `data-ui-transition` or `inert`; `hidden` is applied synchronously on collapse. | all | DISCLOSURE-106 skipAnimation applies the final state at once | 1 |
| DISCLOSURE-106 | `presence.ts` | C only: collapse, then `animation.cancel()` rather than finish. | A cancelled animation counts as finished: the panel hides. | all | DISCLOSURE-106 a cancelled animation completes the exit | 1 |
| DISCLOSURE-106 | `presence.ts` | C only: collapse with an infinite animation running on the panel. | Not waited for: the panel hides after a microtask. | all | DISCLOSURE-106 infinite animations are not waited for | 1 |
| DISCLOSURE-106 | `presence.ts` (subtree) | C only: two finite animations, one on a descendant. | Hidden only after both finish. | all | DISCLOSURE-106 exit waits for subtree animations too | 1 |
| DISCLOSURE-106 | Restore rule | C only: the panel carries an authored `inert`; collapse with an animation, finish, destroy. | The host's `inert` survives or is restored; the controller's temporary `inert` leaves no residue. | all | DISCLOSURE-106 authored inert is preserved | 1 |
| DISCLOSURE-107 | P-03, C-03 | C only: collapsed at attach; expanded at attach. | `--ui-disclosure-panel-width` and `--ui-disclosure-panel-height` are `0px` collapsed and `auto` expanded. | all | DISCLOSURE-107 size properties at attach | 2 |
| DISCLOSURE-107 | P-03 | C only: expand with a running animation. | While it runs both are pixel values equal to the panel's `scrollWidth` and `scrollHeight` at that moment; `auto` after it finishes. | all | DISCLOSURE-107 size properties measure while entering | 1 |
| DISCLOSURE-107 | P-03 | C only: collapse with a running animation. | Pixel values first, then `0px`; they stay `0px` after the exit completes. | all | DISCLOSURE-107 size properties go to zero when exiting | 1 |
| DISCLOSURE-108 | Section 3.3; `DisclosureState` | C only, uncontrolled: `expand()`, `collapse()`, `toggle()`, `setExpanded(true)` (one case each, starting from the state that makes the call effective). | Each emits one request `{reason:'command', key}` with no `originalEvent` and one change; the `expanded` readout follows. | all | DISCLOSURE-108 command emits a command request and commits | 4 |
| DISCLOSURE-108 | Section 3.3 | N only: `toggle()`. | As above in N. | all | DISCLOSURE-108 command works on the native composition | 1 |
| DISCLOSURE-108 | Section 3.3 | C only: `expand()` when expanded, `collapse()` when collapsed. | Ignored: no request. | all | DISCLOSURE-108 a command for the committed value is ignored | 1 |
| DISCLOSURE-108 | Section 4 | C only, controlled: `expand()`. | One request; nothing changes until the host assigns. | all | DISCLOSURE-108 commands in controlled mode are requests | 1 |
| DISCLOSURE-108 | Section 3.3 | C only: call `expand()` on an element that is not attached (parts missing). | No error, no event; `expanded` is `false`. | all | DISCLOSURE-108 commands before attachment are ignored | 1 |
| DISCLOSURE-108 | Section 3.3 | C only: the `expanded` readout across user toggle, controlled update, find reveal, disconnect. | It always equals `aria-expanded`; `false` when detached. | all | DISCLOSURE-108 the expanded readout tracks the committed state | 1 |
| DISCLOSURE-109 | Section 7; shared rules section 10 | C only: collapsed enabled; expanded enabled; collapsed disabled; expanded disabled. | `data-ui-state` is absent, `expanded`, `disabled`, `disabled expanded` (canonical order); never `open`. | all | DISCLOSURE-109 root state tokens follow expansion and disabled | 4 |
| DISCLOSURE-109 | Section 7 | N only: expanded and disabled. | Tokens `disabled expanded` on the root. | all | DISCLOSURE-109 native composition projects the same tokens | 1 |
| DISCLOSURE-109 | Section 7 | C only: scan trigger, panel and root through a full user cycle. | No `data-ui-activity`, `data-ui-result` or `data-ui-state` on trigger or panel, and `data-ui-transition` only ever `entering` or `exiting` on the panel. | all | DISCLOSURE-109 no activity, result or stray tokens are written | 1 |
| DISCLOSURE-109 | Section 3.2 (`isFocusVisibleWithin`) | C only: keyboard-focus an input in the panel. | `root.matches(':has(:focus-visible)')` and `panel.matches(':focus-within')` are true; they are false when focus leaves. | all | DISCLOSURE-109 focus-within is available through platform selectors | 1 |
| DISCLOSURE-110 | Section 3.1; D-046 | [N,C] `data-ui-key="shipping"`; click. | Request and change `detail.key === 'shipping'`. | all | DISCLOSURE-110 events carry the item key | 2 |
| DISCLOSURE-110 | Section 3.1 | C only: no `data-ui-key`. | `key` is `null`. | all | DISCLOSURE-110 a disclosure without a key reports null | 1 |
| DISCLOSURE-110 | Section 3.1 | C only: change `data-ui-key` after attach, then click. | The next request carries the new key. | all | DISCLOSURE-110 the key is read at request time | 1 |
| DISCLOSURE-110 | Section 3.1; conventions section 3 | C only: `data-ui-key=""`. | The element reports a `TypeError` (consumed with `suite.consumeBrowserErrors`) and stays `data-ui-ready="false"`; correcting the key recovers (D-025). | all | DISCLOSURE-110 an empty key is invalid structure | 1 |
| DISCLOSURE-110 | Section 9 | C only: two items with the same key. | The controller does not police uniqueness: both report the key as authored. | all | DISCLOSURE-110 key uniqueness is not enforced here | 1 |
| DISCLOSURE-110 | Section 9 (coordination protocol) | C only: three items under a coordinating host as in section 2.4, single expansion: open `a`, then `b`, then press `b` again. | Each user press yields one request with the item's key; the host leaves exactly one item expanded (`a`, then `b`, then none); items refused or not answered never change on their own; no item emitted a change event (controlled). | all | DISCLOSURE-110 a coordinator can run single expansion over keyed items | 1 |
| DISCLOSURE-110 | Section 9 | C only: the same host, multiple expansion. | Any subset can be expanded; each user press toggles its own item through the request. | all | DISCLOSURE-110 a coordinator can run multiple expansion over keyed items | 1 |
| DISCLOSURE-111 | Section 3.1 | C only, `.options` setter on an attached element: `expanded:'yes'`, `expanded:null`, `defaultExpanded:1`, `disabled:'x'`, `panelRole:'dialog'`, `skipAnimation:'y'` (one case each). | The setter throws `TypeError` naming the option; the previous accepted snapshot stays in force and the state is unchanged (D-038). | all | DISCLOSURE-111 invalid option values are rejected | 6 |
| DISCLOSURE-111 | Section 3.1 | Direct attach with `onExpandedRequest:'x'`, then `onExpandedChange:'x'`. | `attachDisclosure` throws `TypeError` before touching the DOM. | all | DISCLOSURE-111 non-function callbacks are rejected | 2 |
| DISCLOSURE-111 | Section 3.1 | C only: attribute `panel-role="dialog"`. | Ignored (role `group`). | all | DISCLOSURE-111 an invalid enumerated attribute is ignored | 1 |
| DISCLOSURE-111 | Section 4; conventions section 4 | C only: switch control mode in both directions (uncontrolled to `expanded:true`; controlled to `{}`), also with a changed `disabled` in the same snapshot. | Each is rejected with a thrown error; state and `disabled` are unchanged (atomic). | all | DISCLOSURE-111 switching control mode is rejected atomically | 2 |
| DISCLOSURE-112 | Engine fact 9 | N only: two enhanced native disclosures sharing `<details name="g">`, uncontrolled `a` open; open `b`. | The platform closes `a`; `a` reports one request `{value:false, reason:'native'}` and one change; `b` reports its own trigger request and change. | all | DISCLOSURE-112 a name group closes its sibling and the sibling observes it | 1 |
| DISCLOSURE-112 | Section 9 | N only: the same group, both controlled by a coordinating host that answers `b`'s request with `{b:true, a:false}`. | Exactly one open at the end; no revert fight (the host's snapshot agrees with the platform). | all | DISCLOSURE-112 a coordinator and a name group agree | 1 |
| DISCLOSURE-113 | Section 2.2 | A trigger that is a `<div>`; a `<summary>` outside any `<details>`. | The element reports the stated `TypeError`s (consumed) and stays unready; direct attach throws. | all | DISCLOSURE-113 invalid trigger elements are rejected | 2 |
| DISCLOSURE-113 | Section 2.2 | A panel that contains the trigger; an N panel outside the details. | `disclosure panel must not contain the trigger`; `disclosure panel must be inside the details element`. | all | DISCLOSURE-113 invalid panel placement is rejected | 2 |
| DISCLOSURE-113 | Section 2.2 | Duplicate trigger parts; duplicate panel parts. | `Expected one trigger part in …, found 2`; same for panel; unready. | all | DISCLOSURE-113 duplicate parts are rejected | 2 |
| DISCLOSURE-113 | Section 2.2 | Direct attach with the trigger missing; with the panel missing. | Throws `Expected one trigger part in …, found 0`; same for panel. | all | DISCLOSURE-113 direct attachment throws for missing parts | 2 |
| DISCLOSURE-113 | D-025 | Fix a duplicate-part error by removing one. | The element retries and becomes ready without a new error. | all | DISCLOSURE-113 corrected structure recovers | 1 |
| DISCLOSURE-113 | Section 5.2; P-12 | C only: the disclosure inside a `<form>`; trigger with no `type`; click; then one with `type="button"` authored. | No form submission (no `submit` event) and the `type` written is `button` for the first; the authored one is untouched; `FormData` unaffected. | all | DISCLOSURE-113 the trigger never submits a form | 2 |
| DISCLOSURE-113 | Section 4; K01 | [N,C] A form whose collapsed panel holds two named inputs, one of them authored `disabled`; read `new FormData(form)`. | The enabled input is submitted with its value; the authored-disabled one is not (collapsing does not change form participation). | all | DISCLOSURE-113 collapsed panel controls keep their form participation | 2 |
| DISCLOSURE-114 | Section 2.3 | `attachDisclosure(detachedRoot)`. | Throws `attachdisclosure requires a connected root`. | all | DISCLOSURE-114 direct attach requires a connected root | 1 |
| DISCLOSURE-114 | Section 3.1 | Direct attach with callbacks: `onExpandedRequest` returning `false`, then `true`, then nothing; `onExpandedChange` recording. | `false` cancels (no change); `true` and nothing proceed; the change callback runs once per accepted change, after the request callback and with the state projected. | all | DISCLOSURE-114 direct callbacks request and notify | 2 |
| DISCLOSURE-114 | Section 3.3 | Handle shape: `update`, `refresh`, `destroy`, `expand`, `collapse`, `toggle`, `setExpanded`, `expanded`. | All present and callable; `refresh()` picks up a host-changed id, role and panel content without events. | all | DISCLOSURE-114 the direct handle has the documented shape | 1 |
| DISCLOSURE-114 | Section 2.2 | [N,C] Direct attach on an ancestor `div` (no custom element). | Works as the element does; no `data-ui-ready` is written (only the element writes it). | all | DISCLOSURE-114 direct attachment works on a plain ancestor | 2 |
| DISCLOSURE-115 | Section 3.3 | [N,C] In an uncontrolled change, read the DOM in the request listener and in the change listener. | Request time: old state visible (`aria-expanded`/`details.open`/panel); change time: new state fully projected (including focus recovery on collapse); order request then change. | all | DISCLOSURE-115 request sees the old state and change sees the new one | 2 |
| DISCLOSURE-115 | Section 3.3 | C only: flags of `ui-expanded-change`, and whether a controlled accepted change emits one. | Not cancelable, bubbles, composed; no change event in controlled mode. | all | DISCLOSURE-115 change event flags and controlled silence | 1 |
| DISCLOSURE-115 | Section 3.3 | C only, uncontrolled: `update({disabled:true})`, `refresh()` and attachment with `defaultExpanded`. | No `ui-expanded-change` from any of them. | all | DISCLOSURE-115 update, refresh and attach emit no change | 1 |
| DISCLOSURE-116 | Section 3.2; shared rules section 11 | Non-browser evidence, no Playwright case: (1) every behavioural source member and every native group of section 3.2 has a row; (2) the behaviour module imports without a DOM (`node -e "import('…/behaviours/disclosure')"` after the build, no `window`, `document` or `HTMLElement` reference at top level); (3) `styleOwnership` in the spec equals section 5.6. | Reviewed by the orchestrator; recorded in the report, not counted as a browser case. | none | (documentation evidence) | 0 |
| DISCLOSURE-117 | Brief environment; RTL | [N,C] `dir="rtl"` on the root. | Toggle, naming and focus recovery behave as in LTR (no direction-dependent logic). | all | DISCLOSURE-117 right-to-left changes nothing | 2 |
| DISCLOSURE-117 | Brief environment; reduced motion | C only: `page.emulateMedia({reducedMotion:'reduce'})` with `trackHostCleanup` restoring it; toggle with a running animation. | The controller adds no motion and does not depend on the preference: behaviour as normal; presence still waits for animations the host chooses to run. | all | DISCLOSURE-117 reduced motion does not change behaviour | 1 |

Totals per requirement are in section 12.

## 9. Assignment boundary

Allowed files (from `assignments/disclosure.json`):

* `packages/design-system/src/behaviours/disclosure/` (more files in the directory are allowed)
* `packages/design-system/src/elements/disclosure.ts`
* `packages/design-system/tests/browser/disclosure.spec.js`
* `packages/design-system/docs/components/disclosure.md`
* `packages/design-system/docs/implementation/contracts/disclosure.md`
* `packages/design-system/docs/implementation/reports/disclosure.json`

Forbidden: everything in `forbiddenSharedPaths` of the assignment, including `src/internal/`, `src/elements/base.ts` (so C-04 needs the orchestrator), `tests/browser/support/`, the `package.json` files, `src/index.ts` and the rest of `docs/implementation/`. No React file is touched: the existing `Accordion` (`src/native/overlays.tsx`) stays a plain `<details>`.

Reusable surface for DisclosureGroup (the later coordinating family). What it may rely on once this contract is frozen:

| Surface | Contract |
| --- | --- |
| Item identity | The root's `data-ui-key`, optional, a non-empty string, carried as `key` on every request and change. Uniqueness is the group's to enforce. |
| Expansion request | `ui-expanded-request`, cancelable, bubbling, composed, `{value, key, reason, originalEvent?}`. A group listens on its own root, filters on `event.target` being one of its items, and answers by assigning the item's `.options`. |
| Item channel | Items under a group are **controlled**: every item must receive `expanded` before it first attaches (C-05). The group merges into the item's snapshot (`item.options = {...item.options, expanded}`; `get options()` returns the explicit snapshot) because `.options` is a complete snapshot. |
| Group disabled | The group sets `disabled` on each item through the same snapshot; the item's token and trigger projection follow. |
| Platform reveals | A find or `name`-group change arrives at the group as a `find` or `native` request like any other and is refused or accepted the same way (single expansion is therefore enforceable even for a reveal). |
| Readouts | `data-ui-state` token `expanded` and `disabled` on each item root; `expanded` getter. |
| Presence | Per-item; the group does nothing about it. |

Commands (from a worktree root; `ln -s /Users/andy/dev/keel/node_modules node_modules` once):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43217 KEEL_TEST_OUTPUT=test-results/disclosure npx playwright test -c playwright.config.js tests/browser/disclosure.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43217 KEEL_TEST_OUTPUT=test-results/disclosure npx playwright test -c playwright.config.js tests/browser/disclosure.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/disclosure src/elements/disclosure.ts tests/browser/disclosure.spec.js
```

(Decision D-048 adds `scripts/run-browser-suite.mjs`, which runs the three engines in sequence for the whole suite; the per-file command above is still the worker command. The assignment's three required projects are chromium, firefox and webkit, run with one Playwright worker.)

Evidence outputs: the spec file, `docs/components/disclosure.md`, `reports/disclosure.json` in the `templates/worker-report.json` shape, and the passing three-engine run with one Playwright worker. Nothing here depends on a package, version or dependency the repository does not already have.

Blocked or contract-dependent items at dispatch: **C-04** (preserve on reattach) changes `base.ts`; without it DISCLOSURE-008 reattach cases would assert the reset behaviour instead, which is a worse contract. **C-01** registers a new event name. **C-03** is optional. Nothing else needs a shared change.

## 10. Differences and approval

The worker cannot approve any of these. Authority is "proposed" until the orchestrator decides.

| ID | Difference or proposal | Source and Keel | Why | Authority | Affected cases |
| --- | --- | --- | --- | --- | --- |
| P-01 | One callback becomes a request and a change | Source `onExpandedChange(isExpanded)` fires on request when controlled and on a real change when uncontrolled; the callback cannot refuse. Keel: cancelable `ui-expanded-request` always, plus `ui-expanded-change` for accepted uncontrolled changes only | Shared rules sections 7 and 9: requests are cancelable, a committed notification follows acceptance and never `update()`; conventions section 4 | Proposed (C-01 for the new name) | 002, 102, 103, 115 |
| P-02 | Platform-initiated expansion is vetoable by reverting | Source: `beforematch` calls `toggle()`, a controlled host that does not update leaves the panel re-hidden next frame. Keel: the same, as an explicit rule for `find` (C) and `native` (N); D-018's "browser dismissal is not vetoable" is **not** applied because expansion, unlike a dialog's browser dismissal, can be put back | Keeps controlled ownership true (section 4 rule 1) and lets a group enforce single expansion even for a reveal | Proposed (C-02) | 007, 105, 112 |
| P-03 | Size properties renamed and owned as functional geometry | Source `--disclosure-panel-width/height`; Keel `--ui-disclosure-panel-width/height`, written on the panel in C | The source publishes them to let CSS animate to `auto`; they are layout measurements, and the style ownership table lists them | Proposed (C-03); delete with cases 107 if rejected | 107, 011 |
| P-04 | Keyboard activation timing | Source: keyboard toggles on press start (key down), other pointers on press end. Keel: the native click (Enter on keydown, Space on keyup, D-006) | One activation authority | Existing decision D-006 | 003 |
| P-05 | Keys are strings in `data-ui-key` | Source `id?: Key` (`string \| number`); Keel: non-empty string attribute; the DOM `id` is separate | Conventions section 3 | Existing convention | 110 |
| P-06 | No state-token alias for the source selectors | `data-expanded`, `data-disabled`, `data-focus-visible-within` become `data-ui-state` tokens `expanded` and `disabled`; focus-within uses the platform selectors, with no new extension | Shared rules section 10 (no mutable duplicates of browser focus) | Proposed | 109 |
| P-07 | Panel labels are host-rendered | `DisclosurePanelProps.label` and `labelElementType` (`'label'`): the pinned panel never renders a label element; Keel does not render content either. The host labels the panel through `aria-labelledby` or `aria-label` | Shared rules section 3 (controllers do not render host content) | Proposed | 006 |
| P-08 | Panel role is an option | Source `DisclosurePanelProps.role` is a panel prop; Keel `panelRole` on the element (attribute `panel-role`) writes the panel's `role`, overwriting an authored `role` while attached | A part has no options of its own | Proposed | 006, 011 |
| P-09 | Disabled gating is wider than the source's | Source: `isDisabled` disables the trigger only; `beforematch` and group state still toggle. Keel: `disabled` also rejects commands and platform reveals; the host's value channel is not gated | Brief: "disabling blocks expansion changes, including an already-open disclosure; it does not silently close it" | Proposed | 004, 105 |
| P-10 | `aria-hidden` and `inert` during exit | Source writes `aria-hidden={!isExpanded}`; Keel keeps it in C and adds `inert` for the exit window | Brief: closing removes descendants from sequential focus and the accessibility tree during an exit animation | Proposed (exit-window `inert` is new) | 005, 106 |
| P-11 | Native composition capability boundary | N has no presence phase, no size properties and no `aria-expanded` on the summary; `disabled` is `aria-disabled` plus a cancelled click; a platform reveal is reported as `native`, not `find` | Native `<details>` cannot keep content rendered after `open` becomes false without making `details.open` lie (C-06) | Proposed | 001, 004, 105 |
| P-12 | The trigger defaults to `type="button"` | A custom trigger without a `type` gets `type="button"` so it never submits a form | A native `<button>` defaults to submit; the source's `Button` defaults to `button` | Proposed | 113 |
| P-13 | The key is not a DOM id and not unique-checked | See P-05 | | Existing convention | 110 |
| P-14 | React-only members | `render`, `children`/render functions, `className`/`style` functions, `slot`, contexts, `suppressHydrationWarning` | Shared rules section 1 | Integration/appearance deferred | n/a |
| P-15 | The native composition adopts the authored `open` | `defaultExpanded` defaults to the details' authored `open`; options still win | Lets existing `<details open>` markup (and the Keel accordion) upgrade without changes | Proposed | 101 |
| P-16 | `expanded` is not mirrored as `open` | The token is `expanded`; `open` is for popup visibility only | Shared rules section 10 | Existing rule | 109 |
| P-17 | An authored `hidden` on the panel does not decide the state | Brief's anatomy shows `hidden` on the panel; the options decide and the controller owns `hidden` while attached (authored value restored on destroy) | One owner for the projection | Proposed | 001, 011 |
| P-18 | Reveal flash and scroll | A refused platform reveal cannot undo the browser's scroll, and N may paint one frame open before it is closed again | Platform limits; documented | Documented limitation | 105 |

### Changes to existing Keel code

None. `ui-disclosure` is new. The existing React `Accordion` (a plain `<details class="ui-accordion">` with summary and content div), its CSS (`.ui-accordion`, `.ui-accordion > summary`, `.ui-accordion-content`) and the chart-data accordion are untouched; they are the level 2 variant. There is no breaking change. `src/index.ts` and `package.json` `exports` entries are added by the orchestrator.

## 11. Contract issues for the orchestrator

Each needs a decision before freeze. "Proposed interface" is exact.

### C-01 Event vocabulary: `ui-expanded-change` and the `ui-expanded-request` detail

`ui-expanded-request` is registered (cancelable); its comment reads `{value, key?, expanded?, reason, originalEvent?}`, which is ambiguous. Proposed text: `{value: boolean, key: string | null, reason: 'trigger' | 'command' | 'find' | 'native', originalEvent?}` where `value` is the requested expanded state (matching `ui-open-request`'s `value`). A coordinating family that deals in sets of keys should name its own detail field, not reuse `value` for a different type under the same event name; DisclosureGroup's contract will decide (proposal: it answers its items and emits its own `ui-expanded-request` from the group root with `value: string[]`, distinguished by `event.target`).

New name proposed: `'ui-expanded-change': { cancelable: false }`, doc `Non-cancelable notice that the committed expansion changed after acceptance. {value: boolean, key: string | null, reason}`. Semantics: accepted uncontrolled commits only (conventions section 4: committed-change notifications never come from `update()`). Alternative if the orchestrator prefers observation semantics like `ui-open-change`: emit for every actual change including controlled ones; the matrix cases 002, 115 change accordingly. Fallback if no new name is allowed: `ui-value-change` with the same detail, at the cost of ambiguity with fields nested in the panel (a nested field's `ui-value-change` bubbles to the disclosure root).

### C-02 Platform-initiated expansion: vetoable (proposed) or observed

Proposed (this contract): a `find` or `native` expansion is a request. A refusal or a disabled disclosure re-hides it (C: `hidden="until-found"` from a later task; N: `open` written back). Rationale: it is the source's behaviour, it keeps controlled mode honest and it lets a group enforce single expansion. Costs: a one-frame flash in N, the browser's scroll cannot be undone. Alternative (D-018 style): the platform's change is authoritative; the controller reports `ui-expanded-request` as an observation that cannot be cancelled and the host is expected to follow with `expanded`. Then cases 007, 105, 112 become observation cases and the controlled rule in section 4 gains an exception. Decision requested.

### C-03 Panel size properties (optional)

Proposed: adopt `--ui-disclosure-panel-width` and `--ui-disclosure-panel-height` in C as functional geometry (section 5.6; harness `styleOwnership` `[data-ui-part="panel"]` → both). If the orchestrator regards them as appearance-adjacent, reject; section 5.6 shrinks to "none" and cases 107 and the style rows of 011 are removed.

### C-04 Preserve uncontrolled values across reattach (change to `elements/base.ts`)

`UiElement`'s `reattach` effect destroys the handle and attaches a new one without calling `preserve()`; only `release` (disconnect) does. A structure change (replacing the panel) would therefore reset an uncontrolled disclosure to `defaultExpanded`, while moving the same element preserves it. Proposed change in `#execute`: in `case 'reattach'` compute `const preserved = handle ? this.preserve(handle, this.#compose(context)) : {}` before `#destroyHandle()` and send `PRESERVED` with it before `#attach`. Effect: every family that implements `preserve` keeps its uncontrolled value across a structure change. If rejected, DISCLOSURE-008's reattach cases assert reset to `defaultExpanded` instead.

### C-05 Control mode and DisclosureGroup items

Conventions section 4 fixes control mode per attachment, so a group can only control an item that had `expanded` set before the item first attached. Because a parent's `connectedCallback` runs before its children's, a group that assigns item `.options` in its own `connectedCallback` (before waiting for parts) wins in document order. If a group element is defined after its items (late module load), the items have already attached uncontrolled and the group's `update` is rejected. Options: (1) keep the rule and make DisclosureGroup responsible for assigning before attach and for forcing a reattach (remove and re-insert) otherwise; (2) add an explicit migration contract to the item (uncontrolled to controlled only, committed state becomes the host value, no request). Recommendation: (1) now; revisit in the group contract. This contract tests that the mode switch is rejected (DISCLOSURE-111).

### C-06 Presence in the native composition

Proposed: none (P-11). The alternative, keeping `details.open` true during an exit and closing it after the wait, makes the platform state disagree with the committed expansion for the window, which breaks the observation rule (a `toggle` or find in that window cannot be classified). Confirm that an exit animation for N is out of scope and is done with the platform's `::details-content` styling.

### C-07 Press activation timing

Confirm P-04 is an instance of D-006 and needs no new record.

### C-08 `data-ui-key` on the root versus an option

Proposed: attribute only, read at request time (no option, no attribute mapping on the element). A direct-attachment host sets the attribute on the root. Alternative: also accept a `key` option. Not needed by any requirement.

### C-09 Source evidence outside the slice

The slice has declarations only. I read `useDisclosure.ts` and `useDisclosureState.ts` verbatim; `Disclosure.tsx` came back as a tool summary, not verbatim. Facts used from it: `trigger` slot props from `useDisclosure`, group state lookup, `data-expanded`/`data-disabled`/`data-focus-visible-within`, default role `group`, `ButtonContext` cleared for panel children, no inner region. Please confirm or have the file read in full before freeze.

### C-10 Reserved tag subclass for the upgrade case

The upgrade cases register a subclass of the exported production class under a reserved tag. The element module must export `DisclosureElement` (conventions section 6), which it does.

### Not issues

Engine behaviour the contract relies on is recorded in section 1 as measured facts and is asserted in the three engines by the cases that depend on it. If any engine disagrees during implementation I will return the exact case and observation instead of weakening a requirement.

## 12. Status

Draft for review. `contract-ready` is not set.

Requirement coverage by browser case (computed from the matrix above):

**170 matrix rows, 169 of them browser rows producing 265 named browser cases** once the `[N,C]` and parameterised rows are expanded (DISCLOSURE-116 is documentation evidence and has no Playwright case). Every title begins with its requirement ID. Brief requirements 001 to 012 are expanded into independently observable cases; **new requirements resolved by this contract**: 101 native-composition adoption, 102 request protocol specifics, 103 cancellation, 104 relationships and ids, 105 platform-initiated reveal, 106 presence, 107 size properties (optional, C-03), 108 commands and readouts, 109 public projections, 110 identity and the coordination protocol, 111 option validation and control mode, 112 `name` groups, 113 structure validation and forms, 114 direct attachment, 115 event timing and flags, 116 documentation evidence, 117 direction and reduced motion.

| Requirement | Rows | Cases |
| --- | --- | --- |
| DISCLOSURE-001 | 5 | 8 |
| DISCLOSURE-002 | 10 | 19 |
| DISCLOSURE-003 | 10 | 20 |
| DISCLOSURE-004 | 10 | 17 |
| DISCLOSURE-005 | 9 | 17 |
| DISCLOSURE-006 | 7 | 12 |
| DISCLOSURE-007 | 12 | 14 |
| DISCLOSURE-008 | 8 | 12 |
| DISCLOSURE-009 | 11 | 15 |
| DISCLOSURE-010 | 7 | 8 |
| DISCLOSURE-011 | 8 | 11 |
| DISCLOSURE-012 | 1 | 12 |
| DISCLOSURE-101 | 4 | 5 |
| DISCLOSURE-102 | 2 | 3 |
| DISCLOSURE-103 | 2 | 3 |
| DISCLOSURE-104 | 4 | 5 |
| DISCLOSURE-105 | 9 | 9 |
| DISCLOSURE-106 | 8 | 8 |
| DISCLOSURE-107 | 3 | 4 |
| DISCLOSURE-108 | 6 | 9 |
| DISCLOSURE-109 | 4 | 7 |
| DISCLOSURE-110 | 7 | 8 |
| DISCLOSURE-111 | 4 | 11 |
| DISCLOSURE-112 | 2 | 2 |
| DISCLOSURE-113 | 7 | 13 |
| DISCLOSURE-114 | 4 | 6 |
| DISCLOSURE-115 | 3 | 4 |
| DISCLOSURE-116 | 1 | 0 |
| DISCLOSURE-117 | 2 | 3 |

After the orchestrator resolves C-01 to C-10 and the differences in section 10, I will implement against the frozen text and produce the spec, the documentation and the report.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 585b87e. These amendments override anything above that conflicts with them.

- **A-1 (C-01).** `ui-expanded-change` (non-cancelable, `{value, key, reason}`) is registered for accepted uncontrolled commits; the `ui-expanded-request` description now states `{value, key, reason, originalEvent?}` (decision D-051).
- **A-2 (C-02).** Approved: find-in-page/fragment reveals and native `open` changes are requests (reasons `find` and `native`) that are reverted when refused or not accepted by a controlled host (source parity). Record the unavoidable one-frame flash and the unrevertable browser scroll as evidence notes.
- **A-3 (C-03).** `--ui-disclosure-panel-width` and `--ui-disclosure-panel-height` are approved as functional geometry on the custom panel; style ownership `[data-ui-root="disclosure"] [data-ui-part="panel"]` → those two properties only.
- **A-4 (C-04).** Fixed centrally (decision D-051, FOUNDATION-043): a structural reattach carries `preserve()` values, so DISCLOSURE-008's reattach cases assert the uncontrolled state survives.
- **A-5 (C-05).** Control mode stays fixed per attachment; DisclosureGroup will assign its items' options before they first connect. C-06 is confirmed: the native composition has no presence (exit styling is the host's `::details-content` CSS). C-07, C-08 and C-10 are confirmed.
- **A-6 (C-09).** Before implementing, read `packages/react-aria-components/src/Disclosure.tsx` at the pinned commit verbatim from `https://raw.githubusercontent.com/adobe/react-spectrum/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Disclosure.tsx`. If it contradicts any row of this contract, stop and return a contract issue rather than implementing the contradicted row.
- **A-7.** P-01 to P-18 are recorded as orchestrator-classified compatibility differences, not user-approved deviations.
- **A-8.** Use `pointerPress`/`pointerPressAt` for pointer input (D-047).
- **A-9.** Before implementing: delete your untracked draft of this contract, then merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Recorded by the orchestrator on 2026-11-30 under contract change control, after the worker read `Disclosure.tsx` verbatim (amendment A-6) and reported DISC-IMPL-1.

- **R2-1 (DISCLOSURE-006, panel naming).** Source parity replaces the Keel rule: while attached, the controller always writes `aria-labelledby` = the trigger's ID on the panel (the source merges `panelProps` last, so the trigger name outranks host `aria-label` and replaces host `aria-labelledby`). A host `aria-labelledby` is restored on destroy if unchanged. The two DISCLOSURE-006 host-labelling cases per composition now assert this. The orchestrator made the six-line controller change and the case change at integration.
- **R2-2.** DISC-IMPL-2 to DISC-IMPL-6 are accepted as reported.

## Orchestrator correction (revision 3)

Recorded by the orchestrator on 2026-11-30 under contract change control, for DisclosureGroup (its contract issue CG-01).

- **R3-1 (section 4 and DISCLOSURE-111).** One-way control migration: an attached uncontrolled disclosure accepts an `update()` that supplies `expanded`; it becomes controlled, applies the host value without a request or change notification, and any in-flight uncontrolled request is abandoned. Controlled to uncontrolled stays refused. DISCLOSURE-111's first case now asserts the migration; the reverse case is unchanged. Implemented by the orchestrator (decision D-057).
