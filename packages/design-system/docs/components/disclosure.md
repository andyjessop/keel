# Disclosure

A disclosure is a trigger that expands and collapses a panel. Keel gives you two ways to build one, and one controller behind both. The simple way is the browser's own `<details>` and `<summary>`, which needs no JavaScript. When you need more than that (a host that owns the open state, a disabled state, an exit animation, find-in-page that respects your rules) you wrap the same markup in `ui-disclosure`, and the controller adds those capabilities without taking the elements away from you.

Everything below is exercised by `tests/browser/disclosure.spec.js` in Chromium, Firefox and WebKit. The binding specification is `docs/implementation/contracts/disclosure.md` (revision 1).

## Choosing a composition

| | Plain `<details>` | Native composition | Custom composition |
| --- | --- | --- | --- |
| Markup | `details` + `summary` | `ui-disclosure` around the same | `ui-disclosure` with a `<button>` trigger and a panel |
| JavaScript | none | `ui-disclosure` element | `ui-disclosure` element |
| Controlled value, request and refusal | no | yes | yes |
| `disabled` | no | yes (the summary gets `aria-disabled`, its click is cancelled) | yes (the button is natively disabled) |
| Find-in-page / fragment reveal | the platform opens it | observed as a request, can be refused | observed as a request, can be refused |
| Exit and entry animation (presence) | your CSS (`::details-content`) | not supported, see below | yes |
| Panel size custom properties | no | no | yes |
| Native `name` groups | yes | yes | not applicable |

Use plain `<details>` where it is enough. The existing Keel `Accordion` is exactly that and is unchanged.

## Markup

Custom composition. The heading is yours; the controller never writes to it.

```html
<ui-disclosure data-ui-key="shipping">
  <h3><button type="button" data-ui-part="trigger">Shipping details</button></h3>
  <div data-ui-part="panel">
    <input type="text" aria-label="Name">
    <p>Panel content</p>
  </div>
</ui-disclosure>
```

Native composition. The wrapper is only a lifecycle boundary; the `<details>` stays a native element, and its `open` is native state.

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

| Part | Rules |
| --- | --- |
| `trigger` | Exactly one. A `<button>` (custom) or the `<summary>` of a `<details>` (native). Anything else is invalid structure. A button with no `type` gets `type="button"`, so a disclosure inside a form never submits it. |
| `panel` | Exactly one, inside the root, not containing the trigger. In the native composition it is inside the `<details>`. Not a `<details>` itself. |
| `data-ui-key` | Optional, on the root. A non-empty string, carried as `key` on every event. Used by whatever coordinates several disclosures. |

Content in the panel is never removed, cloned or moved. It stays in the DOM and in its form while collapsed, so `new FormData(form)` still includes an enabled collapsed input. A `ui-disclosure` (or any `data-ui-root` element) inside the panel is a separate instance. A missing part makes the element wait, `data-ui-ready="false"`, without an error. A wrong or duplicate part is reported as an error and the element stays unready until you fix the markup.

The controller writes these attributes while attached and restores them on destroy, unless you have changed them since:

* trigger (button): `aria-expanded`, `aria-controls`, `disabled` (only while the option is on), `type="button"` (only if you wrote no `type`), a generated `id` if there is none;
* trigger (summary): `aria-controls`, `aria-disabled="true"` (only while disabled), a generated `id`. Not `aria-expanded`: the platform already exposes a summary's state;
* panel: `role` (`group` or `region`), `aria-labelledby` pointing at the trigger (only when you set neither `aria-label` nor `aria-labelledby` yourself), a generated `id`; in the custom composition also `hidden`, `aria-hidden`, `inert` during an exit, `data-ui-transition` and two size properties;
* root: `data-ui-root="disclosure"` and `data-ui-state`.

`details.open` is written by the controller but never restored: destroying the controller does not collapse what the user opened.

## Using it

```js
import '@keel/design-system/elements/disclosure';

const disclosure = document.querySelector('ui-disclosure');
disclosure.options = { defaultExpanded: true, panelRole: 'region' };
disclosure.addEventListener('ui-expanded-change', (event) => {
  if (event.target !== disclosure) return; // a nested disclosure's events bubble
  console.log(event.detail.key, event.detail.value, event.detail.reason);
});
disclosure.expand();
```

Direct attachment uses the same controller with callbacks instead of events:

```js
import { attachDisclosure } from '@keel/design-system/behaviours/disclosure';

const handle = attachDisclosure(root, {
  onExpandedRequest: (request) => request.reason !== 'find', // return false to cancel (uncontrolled only)
  onExpandedChange: (change) => console.log(change.value),
});
handle.expand();
handle.update({ disabled: true }); // a complete snapshot: omitted options revert to defaults
handle.refresh();
handle.destroy();                  // idempotent; does not collapse a native details
```

The `root` can be any connected ancestor of the parts, or the `<details>` itself. A direct attachment writes no `data-ui-ready`; only the element does.

`.options` and `update()` always take a complete snapshot. At first attachment an explicit option beats its attribute, which beats the default; a later attribute change updates that one field. Properties assigned before the element upgrades are recovered. An invalid value throws a `TypeError` from `.options` or `update()` and the previous snapshot stays in force; an invalid attribute value is ignored.

## Options

| Option | Attribute | Meaning |
| --- | --- | --- |
| `expanded` | none | Controlled expansion. If it is defined at first attachment the host owns the value (see below). `null` and non-booleans throw. |
| `defaultExpanded` | `default-expanded` | Uncontrolled initial value, applied once per attachment. In the native composition an authored `<details open>` is the fallback. |
| `disabled` | `disabled` (presence) | User activation, commands and platform reveals are rejected. An open disclosure stays open. The host's own `expanded` still applies. |
| `panelRole` | `panel-role` | `group` (default) or `region`. A region is named by its trigger unless you label it. |
| `skipAnimation` | `skip-animation` | Custom composition: apply the final state at once. |
| `onExpandedRequest`, `onExpandedChange` | none | Direct attachment only. The element replaces them with events. |

Commands, on the element and the handle: `expand()`, `collapse()`, `toggle()`, `setExpanded(boolean)`. Each is a request with reason `command`. A command for the value it already has is ignored. The readonly `expanded` is the committed value.

## Who owns the value

**Uncontrolled** (no `expanded`). The disclosure owns its state. When the user, a command or the platform asks for a change, `ui-expanded-request` is dispatched first; if you do not cancel it the change is committed, projected, and `ui-expanded-change` follows.

**Controlled** (`expanded` set before the first attachment). You own the state. Every attempt to change it raises `ui-expanded-request`; nothing changes until you assign a new `expanded`. Doing nothing is a refusal, and calling `preventDefault()` does not change that. No `ui-expanded-change` is sent, because you already hold the value. The mode cannot change during an attachment: assigning `expanded` to an uncontrolled disclosure, or removing it from a controlled one, throws and leaves everything as it was.

```js
disclosure.options = { expanded: false };
disclosure.addEventListener('ui-expanded-request', (event) => {
  if (event.target !== disclosure) return;
  if (allowed(event.detail)) disclosure.options = { ...disclosure.options, expanded: event.detail.value };
});
```

The request is `{ value, key, reason, originalEvent? }`. `value` is the requested expanded state. `reason` is `trigger` (the trigger was activated), `command`, `find` (the browser revealed the collapsed custom panel) or `native` (the `<details>` was opened or closed by something other than the controller). The change is `{ value, key, reason }`. Both bubble and are composed, so listen on the element or an ancestor and check `event.target`. At request time the DOM still shows the old state; at change time the new state is projected and, on collapse, focus has already been recovered.

## Activation, focus and the accessibility tree

The trigger is activated through the native click, so mouse, touch, Enter, Space and assistive technology all work, and a held Enter toggles once. A disabled trigger does nothing.

When a collapse hides a panel that contains focus, focus moves to the trigger first, so it is never left inside hidden content. If the trigger cannot take focus (a disabled button) the active element is blurred instead. Expanding never moves focus. A collapsed panel is out of the tab order and, in the custom composition, `aria-hidden`. During an exit animation the panel is still rendered but already `aria-hidden` and `inert`.

## Find in page and fragment links

A collapsed custom panel is `hidden="until-found"`, so the browser can reveal it. When it does, the controller sees `beforematch` and treats it as a request with reason `find`. If you accept (or an uncontrolled disclosure is not cancelled) the panel is expanded. If you refuse, or the disclosure is disabled, the controller re-hides the panel from a later task. In the native composition the platform opens the `<details>` and the controller observes it as a request with reason `native`; a refusal closes it again. Limits: the browser has already scrolled, and the native composition can show one frame open before it closes. The tests drive this with fragment navigation (`#id` to an element inside the panel), which uses the real reveal algorithm; Ctrl+F itself cannot be generated by the test tooling.

## Animation (custom composition)

Keel adds no animation. You animate with CSS or script; the controller only waits. On collapse the committed state changes at once (`aria-expanded="false"`, no `expanded` token), the panel gets `data-ui-transition="exiting"`, and `hidden="until-found"` is applied after the finite animations on the panel and its subtree finish or are cancelled. Infinite animations are not waited for. On expand `data-ui-transition="entering"` is set until the animations finish. A newer change cancels the older wait. `skipAnimation` applies the final state in the same step.

Two custom properties help animate to and from `auto` size: `--ui-disclosure-panel-width` and `--ui-disclosure-panel-height` on the panel. They are `0px` when collapsed, `auto` when expanded, and the measured pixel size while an entry or exit is running.

```css
[data-ui-part="panel"] { overflow: clip; height: var(--ui-disclosure-panel-height); transition: height 200ms; }
```

The native composition has no presence phase and no size properties: closing a `<details>` unrenders its content immediately. Animate it with the platform's `::details-content` and `content-visibility` styling instead.

## Public state

| Where | What |
| --- | --- |
| `ui-disclosure` | `data-ui-ready` `"true"` or `"false"` |
| Root | `data-ui-state`: `expanded` and `disabled` (never `open`) |
| Trigger | `aria-expanded` (button), `aria-controls`, disabled state |
| Panel | `role`, `aria-hidden` and `hidden` (custom), `data-ui-transition` `entering` or `exiting` |

`data-ui-activity` and `data-ui-result` are never written. For keyboard focus within the disclosure use the platform selectors, for example `ui-disclosure:has(:focus-visible)` or `[data-ui-part="panel"]:focus-within`.

## What DisclosureGroup relies on

A later `DisclosureGroup` coordinates several disclosures. It relies on exactly this surface:

* **Identity.** `data-ui-key` on each item, carried as `key` in every request and change. Uniqueness is the group's responsibility.
* **The request protocol.** The group listens for `ui-expanded-request` on its own root, filters on `event.target` being one of its items, and answers by assigning the item's `.options`. For single expansion it also collapses the other items.
* **Controlled items.** Items under a group are controlled: the group assigns `expanded` to every item before the item first attaches, and merges into the item's snapshot (`item.options = { ...item.options, expanded }`) because `.options` is a complete snapshot. A group is also how disabled propagates: it sets `disabled` on each item.
* **Platform reveals.** A find or native-`name` change reaches the group as a `find` or `native` request like any other, so single expansion can be enforced for reveals too.
* **Readouts.** `data-ui-state` tokens `expanded` and `disabled`, and the `expanded` getter.

The tests prove the protocol with a small coordinator over three keyed items, for single and multiple expansion, and with two native disclosures that share a `<details name>`.

```js
group.addEventListener('ui-expanded-request', (event) => {
  if (!items.includes(event.target)) return;
  for (const item of items) {
    const own = item === event.target;
    const expanded = own ? event.detail.value : event.detail.value ? false : item.options.expanded;
    item.options = { ...item.options, expanded };
  }
});
```

## Differences from React Aria

These are recorded in the contract as orchestrator-classified compatibility differences, not user-approved deviations.

* One callback becomes two events. The source's `onExpandedChange` is called on request when controlled and on a real change when uncontrolled and cannot refuse; Keel sends a cancelable request always and a change notification only for accepted uncontrolled changes.
* Keyboard activation follows the native click (Enter on keydown, Space on keyup), not press start.
* Keys are strings in `data-ui-key`; the DOM `id` is separate.
* Panel `label` and `labelElementType` are not rendered; label the panel with `aria-labelledby` or `aria-label`.
* `isFocusVisibleWithin` has no attribute; use `:has(:focus-visible)` or `:focus-within`.
* `disabled` also rejects commands and platform reveals; the source disabled only the button.
* The panel's `role` is an option (`panelRole`) and overwrites an authored `role` while attached.
* The panel's host labelling wins: the controller writes `aria-labelledby` only when you set neither `aria-label` nor `aria-labelledby`. The pinned source always sets `aria-labelledby` to the trigger (see the contract issue recorded in the report).

## Evidence boundaries

Real find-in-page, touch and pen input, screen readers, visual animation and a physical reduced-motion setting are not covered by the browser suite. Animations in the tests are Web Animations started by the test script; reduced motion is emulated.
