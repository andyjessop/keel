# ToggleButton

A toggle button is a native `<button>` that holds one committed on/off value. Its `aria-pressed` attribute always says what that value is. Pressing the button asks for the opposite value, and the host decides whether that request is accepted. The press gesture (the transient `pressed` state while the pointer or key is held) is separate from the value.

The contract this page summarises is `packages/design-system/docs/implementation/contracts/toggle-button.md` (revision 1).

## Three ways to use it

### 1. Plain native button, with `aria-pressed` maintained by you

```html
<button type="button" aria-pressed="false">Bold</button>
```

Nothing from Keel runs. You update `aria-pressed` yourself.

### 2. `<ui-toggle-button>`: the enhancement, with no initialisation code

Import the element once, then put one native button inside the wrapper. The button carries `data-ui-part="toggle"`.

```html
<ui-toggle-button default-selected>
  <button type="button" data-ui-part="toggle" aria-pressed="false">Bold</button>
</ui-toggle-button>
<script type="module">
  import '@keel/design-system/elements/toggle-button';
</script>
```

Use `default-selected` for the starting value when the host has no state of its own. Without it, the start value comes from the host's `aria-pressed` on the button, and otherwise false (see "Starting value" below).

### 3. Direct attachment, in plain JavaScript

```js
import { attachToggleButton } from '@keel/design-system/behaviours/toggle-button';

const handle = attachToggleButton(document.querySelector('#bold'), {
  defaultSelected: false,
  onValueRequest({ value }) {
    return editor.canFormat();   // returning false refuses an uncontrolled change
  },
  onValueChange({ value }) {
    editor.setBold(value);
  },
});
handle.focus();
handle.destroy();                 // a direct attachment is released only by destroy()
```

`attachToggleButton` also accepts the native button itself as the root, and it never replaces or moves the markup.

## Controlled and uncontrolled values

An uncontrolled toggle keeps its own value. You set the starting value with `defaultSelected` (or `default-selected`), and you may refuse a change in the request event.

A controlled toggle takes its value from you. Set `selected` (on the element, use the `options` property; a boolean attribute cannot say "controlled and false"):

```js
const bold = document.querySelector('ui-toggle-button');
bold.options = { selected: editor.isBold() };

bold.addEventListener('ui-value-request', (event) => {
  if (!editor.canFormat()) {
    event.preventDefault();        // refused: the value stays as it was
    return;
  }
  editor.setBold(event.detail.value);
  bold.options = { selected: event.detail.value };   // accepted synchronously
});
```

A controlled toggle never changes its own appearance when pressed. It waits for your next `options` assignment, so a refused or delayed change never shows a false state.

## Events

| Event | When it fires | Cancelable | Detail |
| --- | --- | --- | --- |
| `ui-value-request` | Once for each activation the press service permits, whether or not you accept it | yes | `{ value, reason: 'press', originalEvent }` |
| `ui-value-change` | Uncontrolled mode only, after a request was not refused | no | `{ value, reason: 'press' }` |
| `ui-press` | The press phases: `start`, `change` (with `pressed`), `up`, `end` | no | `{ phase, pointerType, pressed?, x?, y?, key?, shiftKey, ... }` |

A request is raised once for each activation, even if you then refuse it. Changing `options` never raises a request or a change.

## Attributes and options

| Attribute | Option | Meaning |
| --- | --- | --- |
| `default-selected` | `defaultSelected` | The uncontrolled starting value. Presence means true. |
| `exclude-from-tab-order` | `excludeFromTabOrder` | Writes `tabindex="-1"`. |
| `prevent-focus-on-press` | `preventFocusOnPress` | Stops a pointer press moving focus to the toggle. |
| `auto-focus` | `autoFocus` | Focuses the toggle once, when it is created. |

`selected` is an option only, not an attribute. Options replace the whole snapshot when you assign `.options`, so omitted fields return to their defaults.

## Starting value

When the toggle starts, its value is chosen in this order: `selected` (when controlled), then `defaultSelected` (the option, or the `default-selected` attribute), then the button's `aria-pressed` when it is `"true"`, else false. The `aria-pressed` step lets a page that already shows a pressed button keep showing it after the enhancement loads.

## Projection

The native button carries these public state attributes:

- `aria-pressed="true"` or `"false"`, always present once the toggle is ready. This is the committed value.
- `data-ui-state` includes `selected` while the value is true, and `pressed` while a press is in progress. Include `disabled` when the native button is disabled.
- `data-ui-root="toggle-button"` while the toggle is attached.

The wrapper element carries `data-ui-ready`, which is `"true"` once the toggle is attached. There is no `data-ui-activity` or `data-ui-result`, because a toggle has no pending operation.

Style the states with `[aria-pressed="true"]`, `[data-ui-state~="selected"]`, `[data-ui-state~="pressed"]` or `:disabled`. Hover and focus use the browser's own `:hover`, `:focus` and `:focus-visible`.

## Disabled and removed toggles

Disable the toggle with the native `disabled` attribute, on the button or on a `<fieldset>` around it. The controller only reads that attribute, and it never writes it. `aria-disabled="true"` is for assistive technology only; it does not stop activation, as with the button family.

Removing the element releases it, and a pending press or request cannot change anything afterwards. A removed element that is reconnected keeps its uncontrolled value.

## Keys and groups

A toggle may carry `data-ui-key` on its native button. The key identifies the item to a group that owns selection. A standalone toggle does not need a key, and an empty key is an error. Changing the key re-registers the toggle, and an uncontrolled value is kept.

## Migrating from the legacy React `ToggleButton`

The React `ToggleButton` in `src/native/controls.tsx` is a separate, untouched control. It takes `pressed` and `onPressedChange` props, and it renders the `ui-button` class. It is not an alias for `<ui-toggle-button>`, and nothing in this change alters it.

To move a page to the new element, replace the React props with the element's API:

| Legacy React | New element |
| --- | --- |
| `pressed={value}` | `options = { selected: value }` (controlled), or `default-selected` (uncontrolled) |
| `onPressedChange(next)` | the `ui-value-request` event (`event.detail.value`); accept by setting `options` |
| `aria-pressed` written by React | written by the controller; do not write it yourself |
| `className="ui-button"` | keep the class if your CSS needs it; the element adds `data-ui-state` and `aria-pressed` |

The legacy control calls `onPressedChange` after a click, whereas the element asks first. Code that relied on the click has to move to the request event, and a handler that calls `preventDefault()` now refuses the change.
