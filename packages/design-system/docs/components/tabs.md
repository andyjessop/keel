# Tabs

Tabs lets a user switch between panels of content. Keel enhances markup you write yourself: a list of native buttons (or links) and the panels they control. The enhancement adds the roles and relationships, a single tab stop with arrow-key navigation, a selection that you can own or leave to Keel, and the visibility of the panels. It never creates, moves or removes your content.

The contract this page summarises is `packages/design-system/docs/implementation/contracts/tabs.md` (revision 1). It replaces the earlier, narrower Tabs controller; the migration notes at the end list every change that can affect an existing page.

## Two ways to use it

### 1. `<ui-tabs>`: markup, attributes and events

Import the element once and write the parts. Tabs are `<button type="button">` or `<a href>` elements inside the `list` part. Each tab and panel has a stable `data-ui-key`; a tab and the panel with the same key belong together.

```html
<ui-tabs id="t" default-value="b">
  <div data-ui-part="list" aria-label="Settings">
    <button type="button" id="t-tab-a" data-ui-part="tab" data-ui-key="a">Alpha</button>
    <button type="button" id="t-tab-b" data-ui-part="tab" data-ui-key="b">Beta</button>
    <button type="button" id="t-tab-c" data-ui-part="tab" data-ui-key="c" data-ui-disabled>Gamma</button>
  </div>
  <div id="t-panel-a" data-ui-part="panel" data-ui-key="a">Alpha panel</div>
  <div id="t-panel-b" data-ui-part="panel" data-ui-key="b">Beta panel</div>
  <div id="t-panel-c" data-ui-part="panel" data-ui-key="c">Gamma panel</div>
</ui-tabs>
<script type="module">
  import '@keel/design-system/elements/tabs';

  const tabs = document.getElementById('t');
  tabs.addEventListener('ui-value-change', (event) => save(event.detail.value));
</script>
```

Write `type="button"` on every button tab; a button without it would submit an enclosing form. `id`s are optional: a missing tab or panel `id` is generated (`ui-tabs-<n>`, unique in the document) and removed again when the element is removed. Name the list with `aria-label` or `aria-labelledby` on the `list` part.

### 2. `attachTabs`: plain JavaScript

```js
import { attachTabs } from '@keel/design-system/behaviours/tabs';

const handle = attachTabs(document.querySelector('#root'), {
  defaultValue: 'a',
  activation: 'automatic',
  onValueChange: (request) => request.value !== 'c', // returning false refuses (uncontrolled only)
  onValueCommit: (change) => save(change.value),
});

handle.update({ activation: 'manual' });  // a complete snapshot: omitted options return to their defaults
handle.focusKey('b');                      // focus without selecting
handle.refresh();                          // reconcile DOM changes now
handle.destroy();                          // idempotent; call it before you remove the root yourself
```

`attachTabs(root, options)` needs a connected root containing exactly one `list` part, rejects a second attachment of the same root, and throws a `TypeError` for an invalid option (leaving the previous state in place). The behaviour module can be imported without a DOM.

## Parts

| Part | Selector | Notes |
| --- | --- | --- |
| list | `[data-ui-part="list"]` | Exactly one. Receives `role="tablist"`. |
| tab | `[data-ui-part="tab"]` | Inside the list. A `<button>` or an `<a href>`; anything else is reported as an error. `data-ui-key` is required (the older `data-ui-value` still works; `data-ui-key` wins when both exist). |
| panel | `[data-ui-part="panel"]` | Same key as its tab. A tab without a panel is valid (it simply has none); a panel without a tab stays hidden. |
| panels | `[data-ui-part="panels"]` | Optional grouping container. Tabs reads and writes nothing on it. |
| indicator | `[data-ui-part="indicator"]` | Optional; see "Selection indicator". |

A nested `<ui-tabs>` (for example inside a panel) is a separate instance: the outer one never sees its parts.

## Options

| Option | Element attribute | Default | Meaning |
| --- | --- | --- | --- |
| `value` | `value` | uncontrolled | The selected key. Giving it (even `null`) makes the tabs **controlled**; the mode is fixed for an attachment. A key that matches no tab selects nothing. |
| `defaultValue` | `default-value` | none | The initial key when uncontrolled. Applied once; an invalid key falls back to the first enabled tab. |
| `activation` | `activation` | `manual` | `manual`: arrow keys move focus only; Enter, Space or a click selects. `automatic`: selection follows focus. |
| `orientation` | `orientation` | `horizontal` | `vertical` tab lists answer to all four arrow keys. |
| `disabled` | `disabled` | `false` | Every tab is disabled; the selection is kept and shown. |
| `disabledKeys` | | none | Keys of disabled tabs. |
| `shouldFocusWrap` | | `true` | Whether arrow keys wrap from the last tab to the first. No attribute: use `.options`. |
| `panelMount` | `panel-mount` | `retained` | `retained`: you keep every panel mounted. `selected`: lazy panels (below). |
| `forceMountKeys` | | none | With lazy panels, keys whose panel stays mounted while inactive. |

Option keys and values may be numbers; they are compared as strings. On the element, `.options` takes a complete snapshot (callbacks excluded; the element dispatches events instead), a later attribute change updates its own option, and an invalid `.options` value throws from the setter. Boolean attributes use presence: `disabled="false"` is still disabled.

## Controlled and uncontrolled selection

Uncontrolled (the default): Keel commits a selection unless you cancel the request.

```js
tabs.addEventListener('ui-value-request', (event) => {
  if (!allowed(event.detail.value)) event.preventDefault(); // refuse
});
```

Controlled: give Tabs `value`, listen for the request, and assign a new snapshot to accept it. Nothing changes until you do.

```js
tabs.options = { value: 'a' };
tabs.addEventListener('ui-value-request', (event) => {
  tabs.options = { ...tabs.options, value: event.detail.value };
});
```

If you never assign, the request is refused: focus has moved, but the selected tab and its panel are exactly as before. Assigning inside the listener is fine.

## Events

All events bubble and are composed. A nested Tabs' events bubble through an outer Tabs element; check `event.target`.

- **`ui-value-request`** (cancelable) fires once for each user gesture whose target differs from the selected tab. `detail` is `{ value, reason, originalEvent }`. `reason` is `pointer`, `touch`, `pen`, `keyboard` or `virtual` for an explicit activation (a click, Enter or Space, or a script or assistive-technology click) and `focus` when selection follows focus (automatic activation).
- **`ui-value-change`** (not cancelable) fires after a request is accepted: `{ value, reason }`. It also fires with `reason: 'recovery'` when an uncontrolled Tabs has to choose a new tab because the selected one was removed. `update()`, `refresh()`, option changes and reconnecting never fire it.
- **`ui-action`** (not cancelable) fires on a **link tab** that was activated: `{ key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey, originalEvent }`.
- **`ui-view-change`** (not cancelable) is the lazy-panel descriptor; see below.

When a gesture changes the selection, `ui-value-request` comes first, then `ui-value-change`, and the DOM already shows the new selection when `ui-value-change` runs.

## Keyboard and pointer

- One tab is the tab stop (`tabindex="0"`): the focused tab, else the selected one, else the first enabled tab. Tab from outside therefore lands on the selected tab.
- Arrow keys follow the orientation and the writing direction (`dir`); Home and End go to the first and last enabled tab; disabled tabs are skipped; a typed character moves focus to the next tab whose text starts with it (set `data-ui-text` to override the text). Ctrl, Meta and Alt combinations and Page keys are ignored.
- Enter and Space activate the focused tab once (a held key activates once). A click selects on release, not on press.
- Tab leaves the list for the selected panel. A panel with no focusable content gets `tabindex="0"` so it is reachable; one with a focusable control does not.

## Link tabs

A tab written as `<a href="...">` keeps native navigation. Keel never calls `preventDefault()` on an enabled link and never opens links itself. A plain activation (primary button, no modifier, no `target` other than `_self`, no `download`) requests selection of that tab, then dispatches `ui-action`; a modified, `_blank` or `download` activation only dispatches `ui-action`. A refused selection does not stop navigation. A router can take over by calling `event.detail.originalEvent.preventDefault()` in the `ui-action` listener and then assigning the controlled value. Space also activates a focused link tab (a native link ignores it).

In automatic mode, arrowing onto a link tab requests selection but does not navigate; Enter then navigates.

## Panels, presence and animation

Retained panels (the default) stay in your DOM. The selected panel is shown; every other panel is `hidden` and `inert` (so its form controls keep their values and are still submitted, but cannot be focused or clicked). A `required` empty control in a hidden panel still blocks submission; reveal its panel from an `invalid` listener to let the browser focus it.

When the selection changes, the old panel becomes `inert` at once but stays visible while its animations run, with `data-ui-transition="exiting"`; the new panel shows with `data-ui-transition="entering"` until its own animations finish. Keel writes no animation: key your CSS on those attributes, or start Web Animations yourself (from a `ui-value-change` listener, say). Tabs waits for the finite animations the browser reports on the panel and its descendants; infinite animations are ignored. With nothing running, the change completes in the next microtask. Selection never waits for animation. If focus is inside the outgoing panel, it moves to the new tab before the panel is made inert.

## Lazy panels

Set `panel-mount="selected"` and mount only the panels Tabs asks for. Tabs publishes a descriptor in `ui-view-change`: `{ view, revision, reason }`, where `view` is `{ selectedKey, panels: [{ key, mount, phase }] }` (`phase` is `selected`, `exiting` or `inactive`). Render it, then acknowledge it:

```js
tabs.addEventListener('ui-view-change', (event) => {
  for (const { key, mount } of event.detail.view.panels) {
    const existing = tabs.querySelector(`[data-ui-part="panel"][data-ui-key="${key}"]`);
    if (mount && !existing) tabs.querySelector('[data-ui-part="panels"]').append(renderPanel(key));
    else if (!mount && existing) existing.remove();
  }
  tabs.refresh({ viewRevision: event.detail.revision });
});
```

An `exiting` panel must stay until a later descriptor says `mount: false`. A panel that is not mounted loses its local state; keys in `forceMountKeys` stay mounted (hidden and inert) and keep theirs. Start any entry animation before you call `refresh`. Tabs never waits for an acknowledgement; an obsolete one (a revision older than the latest) is ignored, and a malformed argument throws a `TypeError`. A selected tab whose panel has not been rendered yet is valid: it is selected and has no `aria-controls` until the panel appears.

## Selection indicator

Put one `<span data-ui-part="indicator">` anywhere in the root. Tabs keeps four custom properties on it equal to the selected tab's box inside the list: `--ui-tabs-indicator-left`, `--ui-tabs-indicator-top`, `--ui-tabs-indicator-width` and `--ui-tabs-indicator-height` (pixels, physical coordinates). Position and transition the indicator with your own CSS. Tabs never reads or writes selection from it, and an animation on it never delays selection.

## Disabled tabs

A tab is disabled when it has native `disabled`, `aria-disabled="true"`, a `data-ui-disabled` attribute (any value), a key in `disabledKeys`, or the `disabled` option is set. Disabled tabs are skipped by navigation, cannot be pressed or focused with the pointer, and carry `aria-disabled="true"` (written by Keel when you did not). A disabled tab can still be the selected tab: it stays `aria-selected="true"` and its panel is shown. If every tab is disabled the first is selected.

## State for styling

| Where | Attribute |
| --- | --- |
| root | `data-ui-ready="true\|false"`, `data-ui-orientation`, `data-orientation` (legacy), `data-ui-state` tokens `disabled`, `empty` |
| list | `role="tablist"`, `aria-orientation`, `data-ui-orientation` |
| tab | `role="tab"`, `aria-selected`, `aria-controls` (when its panel exists), `aria-disabled`, `tabindex`, `data-ui-state` tokens `selected`, `disabled`, `pressed`; legacy `data-active` and `data-label` |
| panel | `role="tabpanel"`, `aria-labelledby` (unless you wrote a label), `hidden`, `inert`, `tabindex`, `data-ui-transition` |

Hover and focus are the browser's `:hover`, `:focus` and `:focus-visible`. `data-label` is the tab's text with whitespace collapsed; the existing stylesheet uses it to reserve the bold width so tabs do not shift when selection moves. Tabs writes no class and no inline style (except the four indicator properties).

## Readouts and commands

On the element and the handle: `value` (the selected key or `null`), `focusedKey` (the tab stop), `viewRevision`, `acknowledgedRevision`, `focusKey(key)` (returns whether focus moved; never changes the selection) and `refresh()`. After `destroy()` a handle ignores commands and keeps its last readouts. Removing a `<ui-tabs>` destroys it; putting it back preserves an uncontrolled selection.

## Migrating from the earlier Tabs controller

Existing markup (`data-ui-value`, host `id`s, React's gated disabled tabs) keeps working. These behaviours changed:

1. **Request reasons.** `reason` was `'activate'` or `'navigate'`. It is now `pointer`, `touch`, `pen`, `keyboard`, `virtual` (explicit activation) or `focus` (automatic activation).
2. **Disabled and selected.** A disabled selected tab used to show nothing; it now stays selected with its panel shown. If every tab is disabled, the first is selected.
3. **Missing panel or id.** A tab without a panel, or a panel without an `id`, used to throw; both are now accepted (an id is generated).
4. **Panel hiding.** Inactive panels are `inert` immediately and `hidden` after their exit presence (the next microtask without animations), not synchronously.
5. **Panel `tabindex`.** Keel now owns the selected panel's `tabindex` while attached (`0` only if it has no focusable content), which replaces React's static `tabIndex={0}`.
6. **`aria-controls`** is omitted when the panel does not exist.
7. **Element.** `input-value` and `default-open` are no longer observed; `show()` and `hide()` are removed (they did nothing). The element is ready as soon as it has a list, including with no tabs.
8. **Disabled styling.** Tabs disabled by `disabledKeys`, `disabled` or `data-ui-disabled` carry `aria-disabled`, not native `disabled`, so `.ui-tab:disabled` does not match them. Add `.ui-tab[aria-disabled='true']` beside it.
9. **Errors** are `CollectionError` or `TabsStructureError` (both `Error` subclasses) with new messages.
10. **Vertical lists** answer to Left and Right as well as Up and Down.
11. **React.** `Tabs` accepts only `value`, `defaultValue`, `activation`, `orientation` and `onValueChange` (plus `label` and `items`); the new options are not React props.
12. **Replacing the list part** now keeps an uncontrolled selection (the element base carries preserved values across a reattach).

New: typeahead, number keys, `disabled`, `disabledKeys`, `shouldFocusWrap`, `panelMount`, `forceMountKeys`, `ui-value-change`, `ui-action`, `ui-view-change`, readouts, `focusKey` and the indicator part.

## Differences from React Aria

Manual activation is the default (React Aria's is automatic). Selection happens on the native click, not on press start. `aria-controls` is on every tab that has a panel. Inactive panels are hidden and inert rather than unmounted unless you opt into lazy panels, where *you* mount them. Link tabs keep native navigation and never navigate on arrow focus. There is no `TabPanels` size animation and no render-prop, context or `className`/`style` API; the page is styled with your own CSS. The contract lists every difference.

## Evidence

The browser suite `tests/browser/tabs.spec.js` runs in Chromium, Firefox and WebKit. Pen, secondary-button, cancelled-pointer and modified-link cases use constructed events (a simulation), as do the composition cases; touch uses real `touchscreen.tap`. Animation cases start and finish real Web Animations themselves. Physical devices, real IMEs, assistive technology, authored CSS animation and the preserved selected-width styling are not covered.
