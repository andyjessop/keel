# Button

A native `<button>` is already a complete button: it activates with the mouse, touch, Enter and Space, takes focus, submits and resets forms, and has a name and role. Keel adds a small enhancement for what the platform lacks: press phases, a host-owned **pending** state that blocks repeated activation without disabling the button, a host-supplied **result**, focus policies and public state attributes for styling.

Use a plain button when you do not need those. Use the enhancement when you do.

The contract this page summarises is `packages/design-system/docs/implementation/contracts/button.md` (revision 1).

## Three ways to use it

### 1. Plain native button (no Keel code)

```html
<button type="button">Save</button>
```

You get everything the browser provides and nothing from Keel: no press events, no pending state, no `data-ui-*` attributes.

### 2. `<ui-button>`: enhancement without writing initialisation code

Import the element once, then wrap one native button in `<ui-button>`. You drive it with attributes and listen for events.

```html
<form id="f">
  <input name="name" value="Ada" aria-label="Name">
  <ui-button id="host" pending-label="Saving" settled-label="Saved">
    <button type="submit" id="b" name="intent" value="save" data-ui-part="button">Save</button>
    <span id="status" data-ui-part="status"></span>
  </ui-button>
</form>
<script type="module">
  import '@keel/design-system/elements/button';

  const host = document.getElementById('host');
  host.addEventListener('ui-action', async () => {
    host.removeAttribute('result');
    host.setAttribute('pending', '');
    try {
      await save();
      host.setAttribute('result', 'success');
    } catch {
      host.setAttribute('result', 'error');
    } finally {
      host.removeAttribute('pending');
    }
  });
</script>
```

The native button stays yours: write its `type`, `name`, `value`, `form`, `formaction` and the other form attributes, its label and its `disabled` on the `<button>`, not on `<ui-button>`. The element never replaces, moves or clones it.

If the native button has no `type`, the enhancement writes `type="button"` (the source library's default) and puts the absence back when it detaches. To get the same behaviour before the element upgrades, write `type` explicitly. An explicit `type`, including `submit` and `reset`, is never touched.

### 3. `attachButton`: plain JavaScript

```js
import { attachButton } from '@keel/design-system/behaviours/button';

const handle = attachButton(document.querySelector('#b'), {
  onAction({ id, pointerType }) {
    startSave();
  },
});

handle.update({ pending: true, onAction });            // a complete snapshot
handle.update({ result: 'success', onAction });        // pending is back to false
handle.focus();
handle.destroy();                                      // required when you remove the button yourself
```

`attachButton(root, options)` takes either the native button itself or a wrapper element that contains exactly one `[data-ui-part="button"]` button and optionally one `[data-ui-part="status"]` region. `update` replaces the whole option set, so anything you leave out returns to its default (including the callbacks). Invalid option values throw a `TypeError` and leave the previous state in place. Attaching twice to the same button, to a button part that is missing, duplicated or not a `<button>`, or to a root that is not connected, throws.

## Options

| Option | Element attribute | Default | Meaning |
| --- | --- | --- | --- |
| `pending` | `pending` | `false` | The host's work is in progress. Activation is blocked, the button keeps focus and stays in the Tab order, `aria-disabled="true"` is written, and `data-ui-activity="working"` is projected. This is not `disabled`. |
| `result` | `result` | `none` | `none`, `success`, `error` or `cancelled`, supplied by you. Projected as `data-ui-result`, but as `none` while pending. The button never decides an outcome. |
| `autoFocus` | `auto-focus` | `false` | Focus the button once when it is attached. Later updates and reconnects do not move focus. |
| `excludeFromTabOrder` | `exclude-from-tab-order` | `false` | Writes `tabindex="-1"`; your original value is restored when turned off. |
| `preventFocusOnPress` | `prevent-focus-on-press` | `false` | A mouse press does not move focus to the button. Activation still works. |
| `pendingLabel`, `settledLabel` | `pending-label`, `settled-label` | `''` | Text announced in the status region when `pending` starts or ends while the button has focus. Empty means silent. |
| `status` | (use the `status` part) | | A live-region element outside the button; overrides the part. Fixed for an attachment. |
| `onAction`, `onPressPhase` | | | Direct attachment only. `<ui-button>` dispatches events instead. |

Booleans use presence: `pending="false"` is still pending. On the element, a later `.options` assignment is a new complete snapshot; fields it omits fall back to attributes, then defaults. An invalid `.options` value throws from the setter.

## Events

`<ui-button>` dispatches non-cancelable, bubbling, composed events from the host (the native button's own `click` is untouched):

- **`ui-action`** is one completed activation. `detail` is `{ id, pointerType, originalEvent }`: the button's `id` (or `null`), `'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual'`, and the native `click`. Option changes never fire it.
- **`ui-press`** reports press phases. `detail` has `phase` (`start`, `end`, `up`, `change`), `pointerType`, `pressed` (for `change`), the modifier booleans, `x` and `y` (pointer phases) or `key` (keyboard phases).

Order for a mouse click: `start`, `change` (pressed), `up`, `end`, `change` (released), then `ui-action`. Enter activates on keydown (so `ui-action` comes after the first `start` and `change`, before `up`); Space activates on keyup. A held Enter or Space activates once. `up` can occur without a `start` when a press began elsewhere and was released over the button.

Because events bubble, a `<ui-button>` inside another `<ui-button>` (outside its native button) reports to both hosts; check `event.target`.

## What pending does and does not do

While pending, the controller cancels the button's native `click` (default prevented, propagation stopped at its own listener). That blocks form submission and reset, implicit submission from a text field, and invokers such as `popovertarget`. It does not remove other listeners: a click listener you added to the button before attaching still runs; one added afterwards does not. Pointer, key, focus and hover listeners are not affected, and `:hover` keeps matching. `form.requestSubmit()` and `form.submit()` do not click the button and are not intercepted.

If pending is cleared between pressing and releasing, the browser's `click` is the authority and activates (labelled `virtual`).

## State for styling

Written to the native `<button>` only:

| Attribute | Values |
| --- | --- |
| `data-ui-activity` | `idle`, `working` (pending) |
| `data-ui-result` | `none`, `success`, `error`, `cancelled` |
| `data-ui-state` | tokens `disabled` (native `:disabled`, including a disabled `fieldset`), `pressed` (press in progress) |
| `aria-disabled="true"` | only while pending; your original value is restored afterwards |

`<ui-button>` also carries `data-ui-ready="true" | "false"`. A `fieldset` ancestor changing `disabled` is only noticed at attach, on `refresh()` and at the next press start. The enhancement writes no inline style and no class.

## Announcing pending

Put a persistent, empty element with `data-ui-part="status"` inside the `<ui-button>`, outside the native button, and set `pending-label` / `settled-label`. Keel writes `role="alert"` and `aria-live` to it and the message as text; it never creates the region or injects one into `body`. The semantic pending state (`aria-disabled`) is always written, whether or not you announce.

## Differences from React Aria

The press service reports `x`, `y` and `key` but not `continuePropagation` (events propagate normally). Enter activates on keydown rather than keyup. There is no hover API (use `:hover`). Pending cancels the click instead of rewriting `type="submit"`. Announcement text is yours. See the contract for the complete list.
