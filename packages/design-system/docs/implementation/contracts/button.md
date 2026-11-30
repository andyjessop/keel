# Button implementation contract

Status: **draft for orchestrator review, revision 0, not frozen.** This file was drafted by the `button` worker (attempt `button-1`). The worker cannot approve its own omissions or differences; every item that needs a decision is labelled **O-n** (orchestrator decision) or **P-n** (proposed source difference) and collected in the "Differences and approval" section. Nothing in this contract is implemented yet.

## Identity and authority

| Field | Value |
| --- | --- |
| Family ID | `button` |
| Public name | Button |
| Owned parts | `Button` (the native `<button>` and its press/pending enhancement). The optional `status` live region described below is a part of this family, not a separate component. |
| Tag | `ui-button` (a thin light-DOM wrapper; the native button stays the semantic owner) |
| Contract revision | 0 (draft). Contract hash: not yet computed. |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Conventions | `packages/design-system/docs/implementation/conventions.md`, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Brief | `docs/component-kit/components/button.md`, sha256 `567ee6355548ced6f3fa982b6dbdf722408e74824bc1a0b1658dbfa4eaf486b0` |
| Target repository base commit | `e4d13af1991615ae6609ac578dd7b6b62fceccff` (branch `comp/button`) |
| Pinned Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source symbols | `Button`, `ButtonProps`, `ButtonRenderProps` (seed symbols); `ButtonContext` (same file, public); `react-aria` `useButton` inputs `AriaButtonProps`, `AriaBaseButtonProps`, `ButtonProps`, `LinkButtonProps`, `FocusableOptions`, `FocusableProps`, `PressEvents`, `HoverEvents`, `PressEvent`, `HoverEvent` (type closure of the slice) |
| Source links | [Button.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Button.tsx), [useButton.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/button/useButton.ts), [usePress.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/usePress.ts) |
| Audit sections | "### Button", "### Common contract for this family" (chapter "Actions and form controls"), "## Public DOM state vocabulary" in `docs/component-kit/reference/react-aria-audit.md` |
| Source API slice | `packages/design-system/docs/implementation/slices/button.json` (61 records; 22 of them describe other families' types pulled in by the type closure, see the mapping table) |
| Capabilities | K01, K02, K04, K13, K28, K29 (K17 is used for the optional pending announcement) |
| Dependencies | None beyond the shared foundation: `internal/press`, `internal/machine`, `internal/scope`, `internal/controller`, `internal/state`, `internal/events`, `internal/announce`, `elements/base`. No other family. |
| Integrated dependency commit | The base commit above (foundation only). |

### Implementation level per variant

| Variant | Level | Mechanism |
| --- | --- | --- |
| Ordinary native `<button>` with no Keel code | 1, native primitive | Browser: activation (mouse, touch, Enter, Space, assistive technology, `click()`), focus, `disabled`, accessible name, form submission and reset, `form`/`formaction`/… overrides, `popovertarget`/`commandfor`. Nothing is imported. |
| Native button enhanced with press phases, pending, result, focus policies | 3, native enhancement | `attachButton(button, options)` or `<ui-button>` wrapping one native button. The shared press service wraps the native `click`; one flat machine owns pending, result and projections. |

The level-1 variant does not provide press phases, `pending`, `data-ui-*` projections or `ui-action`. A page that only needs a plain button writes a plain button.

### Why both a direct attachment and an element

HTML-only consumers cannot call `attachButton`, and pending behaviour must be reachable without hand-written initialisation. So the family ships both, over one controller:

- `attachButton(root, options)` is the canonical controller. `root` is either the native button itself or a wrapper element that owns exactly one `[data-ui-part="button"]` native button.
- `<ui-button>` is the wrapper. A host imports the element module once and then drives the button with plain DOM: boolean and string attributes (`pending`, `result`, `auto-focus`, …), `.options`, and the `ui-action`/`ui-press` events. The native `<button>` remains a child that the host writes, so labels, `type`, `name`, `value`, `form*` and `disabled` stay ordinary HTML. The element never replaces, clones, moves or re-creates the button.

## Public anatomy

### Plain native button (level 1, no enhancement)

```html
<button type="button">Save</button>
```

### Enhanced element (level 3, no JavaScript initialisation)

```html
<form id="profile">
  <label>Name <input name="name" required></label>
  <ui-button pending-label="Saving" settled-label="Saved">
    <button type="submit" name="intent" value="save" data-ui-part="button">
      Save
    </button>
    <span data-ui-part="status"></span>
  </ui-button>
</form>
<script type="module">
  import '@keel/design-system/elements/button';
</script>
```

The host drives pending and result with the DOM it already has:

```js
const button = document.querySelector('ui-button');
button.addEventListener('ui-action', async () => {
  button.removeAttribute('result');
  button.setAttribute('pending', '');
  try {
    await save();
    button.setAttribute('result', 'success');
  } catch {
    button.setAttribute('result', 'error');
  } finally {
    button.removeAttribute('pending');
  }
});
```

### Direct attachment (level 3, plain JavaScript)

```js
import { attachButton } from '@keel/design-system/behaviours/button';

const handle = attachButton(document.querySelector('#save'), {
  pending: false,
  onAction({ id, pointerType }) {
    startSave();
  },
});
// later
handle.update({ pending: true });       // a complete snapshot
handle.update({ result: 'success' });   // pending is back to its default (false)
handle.focus();
handle.destroy();
```

`@keel/design-system/behaviours/button` and `@keel/design-system/elements/button` are the intended export paths; the orchestrator adds them to `package.json` at integration.

### Selectors, parts and identities

| Part | Selector | Cardinality | Identity | Notes |
| --- | --- | --- | --- | --- |
| Wrapper (element mode) | `ui-button` | one per instance | the element | Instance root (`data-ui-root="button"` is written to it while attached). |
| Button | `[data-ui-part="button"]` | exactly one per wrapper; must be an `HTMLButtonElement` | the element reference (`structure()` entry). `id` is host-owned and optional; it becomes `detail.id` of `ui-action`. | In direct mode the root may be the button itself, in which case the part attribute is optional. |
| Status | `[data-ui-part="status"]` | zero or one per wrapper | the element reference (`structure()` entry) | Optional, host-supplied, persistent, initially empty live region (decision D-005). It must be outside the native button, because the children of a button are presentational and a live region inside one is not reliably announced. The controller never creates it. |
| Content and indicator | anything inside the native button | host-owned | n/a | The pending indicator is ordinary host content inside the button. The controller never hides, removes, moves or labels it. |

Nested boundaries: part queries use `owned()`, so a `[data-ui-part="button"]` inside a nested `ui-*` element or a `[data-ui-root]` subtree is not counted for the outer wrapper. A `<ui-button>` can therefore sit inside another `<ui-button>` (outside the outer native button) without interfering with it.

Missing and invalid structure:

| Situation | Element | Direct attachment |
| --- | --- | --- |
| No button part yet | stays `data-ui-ready="false"`, probes on mutation, attaches when the part arrives. The native button needs nothing, so nothing is disabled. | `Error` ("Expected one button part…") |
| Two or more button parts | the controller throws, the base reports the error with `reportError` and the element stays `data-ui-ready="false"` until the structure is fixed | `Error`, nothing attached |
| Button part is not a `<button>` | same as above (`TypeError`) | `TypeError` |
| More than one status part | same as above | `Error` |
| The native button is already controlled by another attachment | same as above | `Error` ("Button is already attached") |
| Root not connected | n/a (the base attaches only when connected) | `Error` from `lifetime` |

### Options

```ts
export type ButtonResult = 'none' | 'success' | 'error' | 'cancelled';

export interface ButtonActionDetail {
  /** The native button's `id`, or null when it has none. */
  readonly id: string | null;
  readonly pointerType: PointerKind;   // 'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual'
  readonly originalEvent: MouseEvent;  // the native click that activated it
}

export interface ButtonOptions {
  /** Host-owned pending condition. Default false. */
  pending?: boolean;
  /** Host-owned terminal outcome. Default 'none'. Projected only while not pending. */
  result?: ButtonResult;
  /** Focus the button once when the attachment is created. Default false. */
  autoFocus?: boolean;
  /** Write tabindex="-1" so Tab skips the button. Default false. */
  excludeFromTabOrder?: boolean;
  /** Prevent a pointer press from moving focus to the button. Default false. */
  preventFocusOnPress?: boolean;
  /** Text announced in the status region when pending starts and the button has focus. Default '' (silent). */
  pendingLabel?: string;
  /** Text announced in the status region when pending ends and the button has focus. Default '' (clears the region). */
  settledLabel?: string;
  /** Live-region element for announcements. Overrides the `status` part. Fixed for an attachment. */
  status?: HTMLElement | null;
  /** One enabled activation. Direct attachment only; the element dispatches `ui-action`. */
  onAction?: (detail: ButtonActionDetail) => void;
  /** Press phases. Direct attachment only; the element dispatches `ui-press`. */
  onPressPhase?: (detail: PressDetail) => void;
}

export interface ButtonHandle extends Controller<ButtonOptions> {
  focus(options?: FocusOptions): void;
}

export function attachButton(root: HTMLElement, options?: ButtonOptions): ButtonHandle;
```

`PressDetail` and `PointerKind` are re-exported from `internal/press`. The module has no top-level `window`, `document` or `HTMLElement` reference (conventions section 2).

Element attributes (`static attributeOptions`): `pending` (boolean), `result` (enum), `auto-focus` (boolean), `exclude-from-tab-order` (boolean), `prevent-focus-on-press` (boolean), `pending-label` (string), `settled-label` (string). There is no `disabled`, `type`, `name` or `value` attribute on `<ui-button>`: those belong to the native button. A `disabled` attribute written on the `<ui-button>` host has no meaning. Booleans use presence, so `pending="false"` is still pending.

Duplicate attachment: `lifetime` already rejects a second `button` attachment on the same root. Because an element attachment (root is the wrapper) and a direct attachment (root is the inner button) have different roots, the controller also keeps a module-level `WeakSet` of native buttons it currently controls. A second attachment to the same native button throws, and `life.defer` removes the button from the set when the attachment ends.

Option precedence and updates are implemented by `UiElement`: explicit `.options` field, then attribute, then default. A later attribute change updates its field. A later `.options` assignment is a new complete snapshot, and any field it omits falls back to its attribute (if present) and then its default. Note that this is the base class's behaviour for every family: omitted fields fall back to attributes, not directly to defaults.

Invalid values (direct attachment `attachButton` and `update`, and element `.options`): a boolean field that is neither `undefined` nor a boolean, a `result` outside the four values, a label that is not a string, a callback that is not a function, a `status` that is not an `HTMLElement`/`null`/`undefined`, a `status` inside the native button or in another document, and a changed `status` identity during an attachment all throw `TypeError` before any state is touched. For `update` the previous snapshot stays in force. For an element, an invalid `.options` assignment throws from the setter to the caller and an invalid attribute is dropped (the attribute parser already ignores out-of-range enum values and treats them as absent).

## API mapping

Dispositions use the template vocabulary: **implement**, **native equivalent**, **integration deferred** (React/framework only), **appearance deferred**, **compatibility difference**, **blocked**. Rows marked **P-n** or **O-n** are not approved until the orchestrator accepts them.

Requirement IDs refer to the acceptance matrix below.

### Source members that carry behaviour

| Source member | Keel surface | Type and allowed values | Default | Initial / update / reset semantics | Owner and reflection | Requirement IDs | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `Button` (value, `react-aria-components/Button`) | native `<button data-ui-part="button">` + `<ui-button>` + `attachButton` | see anatomy | n/a | `attachButton` creates one attachment; the element attaches when its button part exists and reattaches if the button or status part is replaced | native button owns semantics; controller owns only the fields in the ownership table | BUTTON-007, 008, 010, 011, 012 | implement |
| `ButtonProps.isPending` | option `pending`; element attribute `pending` | boolean | `false` | The host sets and clears it. Setting it ends any press in progress, suppresses activation, writes `aria-disabled="true"` and projects `data-ui-activity="working"`. Update replaces; omitted reverts to `false`. | host (input); controller writes `aria-disabled` while pending and `data-ui-activity` | BUTTON-003, 006, 101, 103, 106 | implement. Differences from React Aria in P-3, P-4, P-5. |
| `ButtonProps.isDisabled` | native `disabled` attribute on the button (observed, never written) | boolean attribute | absent | Controller reads `:disabled` at attach, on `disabled` attribute mutation, at every pointer press start and on `refresh()`. It suppresses press and activation and projects the `disabled` token. | native; token is a read-only projection | BUTTON-003, 004, 101, 110 | native equivalent (the brief requires native disabled for ordinary disabled buttons) |
| `onPress` (and `onClick` alias) | `ui-action` event (element); `onAction` (direct); the native `click` event for hosts that want it | `ButtonActionDetail` | n/a | One per enabled, non-pending activation. Never from `update`. Fires on the native click: Enter on keydown, Space on keyup, pointer on release over the target. | controller emits; host consumes | BUTTON-001, 002, 009, 104 | implement. Enter timing difference is D-006. Detail differences in P-1. |
| `onPressStart`, `onPressEnd`, `onPressUp`, `onPressChange`, `PressEvent.type` | `ui-press` event (element); `onPressPhase` (direct); `detail.phase` `'start' \| 'end' \| 'up' \| 'change'`, `detail.pressed` for `change` | `PressDetail` from `internal/press` | n/a | Phases come from the shared press machine. `up` can occur without a prior `start` (press began elsewhere). | controller emits | BUTTON-001, 002, 003, 104 | implement. Detail differences in P-1. |
| `PressEvent.pointerType`, `shiftKey`, `ctrlKey`, `metaKey`, `altKey` | `detail.pointerType` (`mouse`, `pen`, `touch`, `keyboard`, `virtual`), modifier booleans (phases) | as source | n/a | `ui-action` carries `pointerType` and the native click as `originalEvent` (modifiers readable there). | press service | BUTTON-001, 002, 104 | implement |
| `PressEvent.target` | `event.target` of the dispatched `ui-press`/`ui-action` (the `ui-button` host) or the native button for `originalEvent.target` | n/a | n/a | n/a | native | BUTTON-104 | native equivalent |
| `PressEvent.x`, `y`, `key`, `continuePropagation` | not provided | n/a | n/a | `x`, `y` are not available from the shared service; `key` is the `originalEvent` for keyboard activations; `continuePropagation` is replaced by ordinary DOM bubbling (events already propagate) | n/a | BUTTON-104 | **P-1** compatibility difference |
| `ButtonProps.autoFocus` | option `autoFocus`; attribute `auto-focus` | boolean | `false` | Applied once, when the attachment is created, and only if the button is not disabled. `update()` never moves focus. A reconnected or reattached element does not refocus; a newly created element does. | controller calls `button.focus()` once | BUTTON-005 | implement. The native `autofocus` attribute stays host-owned and untouched. |
| `excludeFromTabOrder` | option `excludeFromTabOrder`; attribute `exclude-from-tab-order` | boolean | `false` | While true the controller owns `tabindex="-1"`. Turning it off restores the host's original value (or removes the attribute). The button stays focusable by pointer and by `focus()`. | controller writes `tabindex` while true | BUTTON-005, 011 | implement |
| `preventFocusOnPress` | option `preventFocusOnPress`; attribute `prevent-focus-on-press` | boolean | `false` | Passed to the press service, which cancels the default of `mousedown`. Activation and keyboard focus are unaffected. | press service | BUTTON-005 | implement |
| `onFocus`, `onBlur`, `onFocusChange`, `onKeyDown`, `onKeyUp` | native `focus`, `blur`, `focusin`, `focusout`, `keydown`, `keyup` listeners on the button | DOM events | n/a | Host listeners; the controller does not wrap them. Pending does not suppress them. | native | BUTTON-107 | native equivalent |
| `onHoverStart`, `onHoverEnd`, `onHoverChange`, `HoverEvent`, `HoverEvents`, `isHovered` | native `pointerenter`/`pointerleave`/`:hover` | DOM events | n/a | Not wrapped. React Aria disables hover handling while pending; here `:hover` and host listeners continue (hosts can key off `data-ui-activity="working"`). | native | BUTTON-107 | **P-2** compatibility difference |
| `isPressed` (render prop) | `data-ui-state~="pressed"` on the native button | token | absent | Follows the press service `change` phase. False when the pointer leaves, true again on re-entry. | read-only projection | BUTTON-002, 101 | implement |
| `isFocused`, `isFocusVisible` | `:focus`, `:focus-visible` | pseudo-classes | n/a | No duplicate flag (shared rules section 10). | native | BUTTON-107 | native equivalent |
| `isDisabled`, `isPending` (render props) | `data-ui-state~="disabled"`; `data-ui-activity="working"` | projections | absent / `idle` | as above | read-only projections | BUTTON-101 | implement |
| `data-pending`, `data-pressed`, `data-disabled`, `data-hovered`, `data-focused`, `data-focus-visible` selectors | `data-ui-activity`, `data-ui-state`, `:hover`, `:focus`, `:focus-visible` | n/a | n/a | n/a | read-only | BUTTON-101 | implement or native; no old CSS aliases exist for these in the repository |
| (not a source member) result of pending work | option `result`; attribute `result`; projection `data-ui-result` | `'none' \| 'success' \| 'error' \| 'cancelled'` | `'none'` | Host-supplied. Projected as `none` while pending, as the option value otherwise. The button never sets it. | host input; controller projects | BUTTON-006, 101 | implement. New option name: **O-5**. |
| (not a source member) pending announcement | options `pendingLabel`, `settledLabel`, `status`; part `status` | strings, element | `''`, `''`, part | See "Pending announcement". | controller writes live-region attributes and text | BUTTON-103 | implement. **O-3**. |
| (not a source member) `ref.focus()` capability | command `focus(options?)` on the handle and the element | `FocusOptions` | n/a | Focuses the native button if attached and not disabled; otherwise a no-op. | native focus | BUTTON-108 | implement. **O-4**. |

### Native attribute groups (host-owned, never written by the controller)

| Group | Members | Disposition |
| --- | --- | --- |
| Form participation | `type`, `name`, `value`, `form`, `formaction` (source `formAction`, string form only), `formenctype`, `formmethod`, `formnovalidate`, `formtarget` | native equivalent. **O-1** covers `type` (source default `button`). |
| Popover and command invokers (native facilities outside the source) | `popovertarget`, `popovertargetaction`, `commandfor`, `command` | native equivalent; they follow the cancelled click while pending |
| Identity and naming | `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `title`, button content | native equivalent |
| ARIA state passed through | `aria-controls`, `aria-current`, `aria-expanded`, `aria-haspopup`, `aria-pressed`, `aria-disabled` | native equivalent. The controller only writes `aria-disabled` while `pending` (ownership table). The controller never changes the others. A host `aria-disabled="true"` is ARIA only; use native `disabled` to make a button unavailable. |
| Global attributes | `dir`, `lang`, `hidden`, `inert`, `translate`, `draggable`, `class`, `slot`, `data-*` | native equivalent. The controller never writes `class`. |
| DOM event handler props (`on*` and `on*Capture`) | `onClickCapture`, `onAuxClick(Capture)`, `onContextMenu(Capture)`, `onDoubleClick(Capture)`, `onMouseDown/Enter/Leave/Move/Out/Over/Up` (+`Capture` where listed), `onTouchCancel/End/Move/Start` (+`Capture`), `onPointerDown/Move/Up/Cancel/Enter/Leave/Over/Out` (+`Capture` where listed), `onGotPointerCapture(Capture)`, `onLostPointerCapture(Capture)`, `onScroll(Capture)`, `onWheel(Capture)`, `onAnimationStart/End/Iteration(Capture)`, `onTransitionCancel/End/Run/Start(Capture)`, `onDrag`, `onDragStart`, `onDragEnd` | native equivalent: `addEventListener` (capture where needed). Pending stops the native click for later listeners on the same button, see BUTTON-106 and P-4. |

### Source members that are not Keel surfaces

| Source member | Classification | Reason | Disposition |
| --- | --- | --- | --- |
| `ButtonProps.className`, `style`, `ClassNameOrFunction`, `StyleOrFunction`, `StyleRenderProps` | appearance | Keel keeps CSS external; hosts style `.ui-button` (existing class) and the `data-ui-*` projections | appearance deferred |
| `ButtonProps.children`, `ChildrenOrFunction`, `RenderProps` | host-rendering | Content is host markup inside the native button, including any pending indicator | native equivalent |
| `ButtonProps.render`, `DOMRenderProps`, `DOMRenderFunction`, `slot`, `SlotProps`, `ButtonContext`, `ContextValue` | framework-integration | React render override and context slots. Keel uses explicit `data-ui-part` markup. | integration deferred |
| `suppressHydrationWarning`, React `onClick` typing, `formAction` function form | framework-integration | React-only | integration deferred |
| `LinkButtonProps` (`href`, `target`, `rel`, `elementType`) | native-platform | Omitted from `ButtonProps` by the source; a link is the Link family | not applicable to Button |
| `FocusableOptions.isDisabled`, `FocusableProps.children`, `FocusableElement`, `KeyboardEvent`, `Key` | internal-extension / types | Declarations that support the hooks | not applicable |
| `ComboBox*`, `NumberField*`, `MenuTrigger*`, `useFilter`, `Filter`, `ValidationResult`, `Node`, `SelectionMode`, `OverlayTriggerProps`, `ValueType`, `ValidationState`, `ChangeValueType` and the other `react-stately` records in the slice | other families | Pulled in by the type closure of `ButtonProps`' file; owned by `combobox`, `number-field`, `menu` and similar | not applicable to Button |

## Value channels and form behaviour

Button has no value channel: it neither holds a value nor has a controlled/uncontrolled mode. `pending` and `result` are host-owned inputs, not channels with a request/acceptance protocol, because the button never requests a change to them. BUTTON-009 is therefore a not-applicable requirement with specific negative cases (see matrix).

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| none (button has no value) | n/a | n/a | none. `ui-action` and `ui-press` are notifications, not requests. | n/a | n/a | see below |
| `pending` (host input) | option or attribute | `false` | none | `update()` or attribute change takes effect at once | form reset does not touch it | does not affect submission by itself |
| `result` (host input) | option or attribute | `'none'` | none | as above | form reset does not touch it | none |

Submission is entirely native and the controller never reads or writes `type`, `name`, `value`, `form` or any `form*` attribute:

- A submit button that is the submitter contributes its `name`/`value` as one entry (`new FormData(form, event.submitter)`), only if it has a non-empty `name`. `new FormData(form)` alone never includes a button.
- Other buttons contribute nothing, in particular a `type="button"`, a `type="reset"` and any button that was not the submitter.
- A disabled button cannot be activated and contributes nothing.
- A pending button is not disabled, but its click is cancelled by the press service (default prevented, propagation stopped), so it does not submit, reset or invoke a popover, and it contributes nothing. This also covers implicit submission, where the browser synthesises a click on the form's default submit button after Enter in a text field.
- External association (`form="f1"` on a button outside the form), `formaction`, `formenctype`, `formmethod`, `formnovalidate` and `formtarget` are native. `formnovalidate` bypasses constraint validation; a submit button without it is blocked by an invalid control, and the control's `invalid` event fires.
- Scope limit: `form.requestSubmit(submitter)` and `form.submit()` do not click the button, so the press service cannot intercept them. A host that wants pending to block programmatic submission must check its own state. The contract does not claim otherwise.
- Event order for a submit activation: press phases (as D-006 for the activation key), then `ui-action`, then the browser's `submit`.

Native `reset` behaviour is native: a `type="reset"` button restores form controls to their defaults and does not reset `pending` or `result`.

## DOM ownership and semantics

| Element / part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Native `<button>` | content, `id`, `type`, `name`, `value`, `form`, `form*`, `disabled`, `class`, `title`, `hidden`, `inert`, all `aria-*` except while `pending`, `tabindex` except while `excludeFromTabOrder`, `autofocus`, `popovertarget`, `command*` | `data-ui-activity`, `data-ui-result`, `data-ui-state` (tokens `disabled`, `pressed`); `aria-disabled="true"` only while pending; `tabindex="-1"` only while `excludeFromTabOrder`; in direct mode with the native button as root, `data-ui-root` | activation (`click`), focusability, accessible name from content, `disabled`, form owner and submission, `:hover`, `:focus`, `:focus-visible` | every written attribute is restored on destroy only if it still equals the controller's last write (`lifetime`). While pending, the host's original `aria-disabled` is captured first and written back when pending ends if the attribute still reads `true`; if the host changed it meanwhile it is left alone. `tabindex` behaves the same way. |
| `<ui-button>` host | tag, the seven attributes, children | `data-ui-ready` (base), `data-ui-root` (lifetime) | none | base removes nothing it did not write; `lifetime` restores `data-ui-root` |
| Status part | element, `id`, `class`, initial empty content | `role` (`alert`), `aria-live` (`assertive`), `aria-atomic` (`true`) while attached; text content (the announced message) | none | attributes restored if unchanged; text cleared on destroy only if it still equals the last announced message |
| Button content (including the pending indicator) | everything | nothing | none | not applicable; the controller never mutates the button subtree |

Roles, names and relationships: the native button keeps role `button`. Its accessible name is host content or host `aria-label`/`aria-labelledby`. The controller writes no name, description or relationship. Pending adds `aria-disabled="true"` (source parity) and the optional live announcement. The pending indicator stays in the accessibility tree because the controller never hides it, and the semantic pending state is written synchronously with the update, so a host's visual delay for the indicator cannot delay it.

Focus model: native. Tab reaches an enabled, non-excluded button, including a pending one. A disabled button is not focusable. Pointer press focuses the button except under `preventFocusOnPress` (WebKit does not focus a button on mouse click at all, D-017).

Keyboard: Enter activates on keydown (native click), Space activates on keyup (native click). Held Enter does not repeat the activation (the press service prevents the repeated keydown's default), held Space activates once on release. Neither key scrolls the page when the button is focused. Escape, arrows and other keys are not handled.

Pointer: primary mouse button, primary touch and pen. Secondary and middle mouse buttons produce neither press phases nor activation. Releasing outside the button cancels activation; leaving and re-entering before release restores it.

Touch: a tap is one activation labelled `touch`. Emulated touch (Playwright `tap`) is not physical-device evidence.

Owned functional style properties: **none.** The controller never calls `life.style`. The spec's `styleOwnership` is `[]`. It writes no inline style, no `class`, no colour or typography.

## Pending announcement

Pending has two parts that must not be confused: the semantic state (always on, synchronous) and the optional live announcement (host-supplied text).

- Semantic: `aria-disabled="true"`, `data-ui-activity="working"`, press and activation suppressed, button still focusable.
- Announcement: when `pending` changes while the native button has DOM focus and a status region exists, the controller announces `pendingLabel` (entering) or `settledLabel` (leaving) through `createAnnouncer(life, region, 'assertive')`. An empty label announces nothing; leaving pending with an empty `settledLabel` clears the region so the old message is not re-read. Focus is read from `document.activeElement` at that moment (React Aria also announces only while the button has focus). The initial attachment never announces. No text is built in, so there is nothing to localise inside the library (D-005: the host owns the region and its wording).
- A repeated identical message is cleared and rewritten in the next animation frame by the announcer, so the same text is announced on a second pending cycle.

## State machines

Three independent flat owners cooperate. Only the button owner is new.

| Owner | Where | Role |
| --- | --- | --- |
| Element lifecycle | `UiElement` in `elements/base.ts`, unchanged | detached, waiting, attaching, ready, failed; readiness projection; option and attribute composition; reattach when `structure()` changes. This contract only supplies `partsComplete()`, `structure()`, `attachController()`, `eventOptions()`, `focus()` and `static attributeOptions`. |
| Press | `attachPress` in `internal/press.ts`, unchanged (idle, pointer-inside, pointer-outside, keyboard, stopped) | native click is the activation authority; phases; suppresses activation while blocked; labels pointer type. The button hands it `{disabled, pending, preventFocusOnPress}` and receives phases and activations as callbacks. |
| Button | `src/behaviours/button/` (new) | pending, result, native disabled observation, pressed projection, notifications, announcement, owned attributes and destroy. |

### Button owner

`defineMachine({ id: 'button' })`, one owner per attachment, created by `attachButton`. Guards and transitions are pure. DOM reads (`:disabled`, `document.activeElement`, attribute values) happen in effects and `commit`, and report back as events.

States: `attaching` (initial, only `INIT` is meaningful), `idle` (not pending), `working` (pending), `stopped` (terminal).

Context:

| Field | Meaning |
| --- | --- |
| `options` | the validated, complete option snapshot (never partial) |
| `disabled` | the latest native observation of `button.matches(':disabled')` |
| `pressed` | the latest `pressed` from a press `change` phase |

Events:

| Event | Sent by |
| --- | --- |
| `INIT` | `attachButton`, once, after every resource exists |
| `UPDATE {options}` | `handle.update` (the element's `update` effect and `refresh` go through it) |
| `NATIVE {disabled}` | the `disabled` attribute observer, and the `observe` effect |
| `REFRESH` | `handle.refresh()` and the capture-phase `pointerdown` listener on the button |
| `PHASE {detail}` | the press service `onPhase` callback |
| `ACTIVATE {detail}` | the press service `onActivate` callback |
| `FOCUS` | `handle.focus` (only to keep the command inside the owner; effect `focus`) |
| `DESTROY` | `handle.destroy` |

Effects (executed after `commit`, in the order listed per row): `syncPress` (call `press.update({disabled, pending, preventFocusOnPress, …})`), `announce {message}`, `focusInitial`, `focus {options}`, `observe` (read `:disabled`, send `NATIVE`), `notifyPhase {detail}`, `notifyAction {detail}`, `release`.

`commit` is the projection. For every accepted step except into `stopped` it writes, in this order: `data-ui-activity`, `data-ui-result`, `data-ui-state`, `aria-disabled`, `tabindex`, all through `life.attr`/`projectActivity`/`projectTokens`. Because it runs on every accepted step, a host edit to a controller-owned field is overwritten at the next accepted step (for example the next press phase). Fields the controller does not own are never touched.

| State | Event | Guard | Next state | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| attaching | INIT | `options.pending` | working | `options`, `disabled` from the attach-time read, `pressed=false` | `focusInitial` (only if `autoFocus` and not disabled) | accepted |
| attaching | INIT | not pending | idle | as above | `focusInitial` | accepted |
| attaching | any other event | | attaching | | | ignored ("not started") |
| idle | UPDATE | `options.pending` | working | `options` replaced | `syncPress`, `announce(pendingLabel)` | accepted |
| idle | UPDATE | not pending | idle | `options` replaced | `syncPress` | accepted |
| working | UPDATE | `options.pending` | working | `options` replaced | `syncPress` | accepted |
| working | UPDATE | not pending | idle | `options` replaced | `syncPress`, `announce(settledLabel)` | accepted |
| idle, working | NATIVE | `disabled` equals `context.disabled` | same | | | ignored ("unchanged") |
| idle, working | NATIVE | differs | same | `disabled` | `syncPress` | accepted |
| idle, working | REFRESH | | same | | `observe` | accepted |
| idle, working | PHASE | `detail.phase === 'change'` | same | `pressed = detail.pressed` | `notifyPhase` | accepted |
| idle, working | PHASE | other phase | same | | `notifyPhase` | accepted |
| idle | ACTIVATE | not `context.disabled` | idle | | `notifyAction` | accepted |
| idle, working | ACTIVATE | `context.disabled` | same | | | rejected ("disabled") |
| working | ACTIVATE | | working | | | rejected ("pending") |
| idle, working | FOCUS | not `context.disabled` | same | | `focus` | accepted |
| idle, working | FOCUS | `context.disabled` | same | | | ignored ("disabled") |
| idle, working | DESTROY | | stopped | | `release` | accepted |
| stopped | INIT, UPDATE, NATIVE, REFRESH, PHASE, ACTIVATE, FOCUS, DESTROY | | stopped | | | ignored ("stopped"; an event that reaches a stopped owner is counted as a late callback, so callbacks from the press service are gated on an `open` flag and never reach it after release) |

Invariants:

1. `state === 'working'` exactly when `options.pending` is true in the latest accepted snapshot.
2. After every step settles, the press service has been given the same `{disabled, pending}` as the context (`syncPress` is in every row that changes either).
3. `pressed` is true only between a press `change: true` and the next `change: false`. A press in progress when `pending` or `disabled` turns true is ended by the press service, which sends `end` and `change: false`, so the token clears.
4. `ACTIVATE` is rejected while pending or disabled even though the press service already suppresses the click. The two checks are independent so neither depends on the order of option updates.
5. The machine starts no timer and no operation. The only counted resources are listeners, one `MutationObserver` on the button's `disabled` attribute, the press service's own scope, and (for repeated announcements only) one animation frame inside the announcer. All are acquired through the lifetime scope.

Effect ordering and reentrancy:

- One serial queue per owner. A host callback invoked by `notifyAction` or `notifyPhase` may call `handle.update(…)`, `handle.focus()` or `handle.destroy()` synchronously. Those sends are queued while the owner drains and run after the current effect returns. The outermost call drains the queue before it returns.
- `release` runs in this order: set `open = false` (so the press service's teardown phases are not forwarded to the host), `press.destroy()`, clear the pending announcement frame, `life.destroy()` (which restores attributes, runs the status-text clean-up registered with `life.defer`, and releases the attachment), then `owner.stop()`. Destroy is idempotent. After destroy the handle's `update`, `refresh`, `focus` and `destroy` are no-ops that do not throw.
- Disconnecting an element mid-press therefore emits no `ui-press` phases from the detached element, leaves no document listener behind, and does not activate.
- An `UPDATE` that arrives in the middle of a press (for example a label change) leaves the press machine's state alone, because `syncPress` only changes the press service when `disabled`, `pending` or `preventFocusOnPress` changed value; the unchanged flags do not end a press.
- The click that completes a press begun while pending is a documented consequence of D-006: if pending is cleared before release, the native click is permitted and activates (BUTTON-003 row 3.8, O-6).

Native state is observed, not duplicated: `disabled` is read from `:disabled` (covering `fieldset` ancestors), focus from `document.activeElement` at announcement time, activation from the native `click`, form state is never mirrored.

### Element lifecycle contributions

| Hook | Contract |
| --- | --- |
| `family` | `'button'` |
| `partsComplete()` | at least one owned `[data-ui-part="button"]` exists. Two or more is deliberately "complete" so that `attachController` reports it through the base's error path. |
| `structure()` | `[buttonPart, statusPart \| null]`. A change destroys the attachment and reattaches. |
| `attachController(options)` | `attachButton(this, {…options, autoFocus: options.autoFocus && !this.#attachedOnce})`, then sets the private "has attached" flag. The flag is only set after a successful attach, so a structurally invalid element that is later fixed still autofocuses once. |
| `eventOptions()` | `onAction: (d) => emit(this, 'ui-action', d)`, `onPressPhase: (d) => emit(this, 'ui-press', d)`. Both events are non-cancelable, so the return value is ignored. |
| `preserve()` | none: the element holds no uncontrolled semantic value. `pending` and `result` live in the element's explicit options or attributes and therefore survive reconnect unchanged. |
| `focus(options)` | proxies to the handle; no-op while waiting, failed or detached. |
| `static observedSubtreeAttributes` | none (the base already observes `disabled`, `data-ui-part` and `id`). The controller owns its own `disabled` observer so direct attachments are covered too. |
| Adoption | the base disconnects (destroys) and reconnects (reattaches) in the new document. All document-level press listeners are acquired on `button.ownerDocument` at attach time. |

## Public projections

| Subject | Projection | Meaning | Source of truth | Semantic / native counterpart |
| --- | --- | --- | --- | --- |
| `<ui-button>` host | `data-ui-ready="true" \| "false"` | `true` after the controller attached and reconciled; `false` while waiting for the button part, while failed (invalid structure) and while detached | element lifecycle (base) | none; the native button is usable regardless. Not written in direct mode. |
| native `<button>` | `data-ui-activity="idle"` or `"working"` | `working` while the host marks the button pending. `loading` is never written. | button owner state | `aria-disabled="true"` while pending |
| native `<button>` | `data-ui-result="none" \| "success" \| "error" \| "cancelled"` | the host's outcome; `none` while pending. Never inferred from a callback or a returned promise. | `options.result` and state | none |
| native `<button>` | `data-ui-state` tokens `disabled`, `pressed` | `disabled`: native `:disabled`. `pressed`: transient press in progress with the pointer inside (or a key held). Never `selected`; pending does not add `disabled`. | native observation; press service `change` | native `disabled`; no ARIA state for pressed |
| native `<button>` (direct, root is the button) or `<ui-button>` (element) | `data-ui-root="button"` | instance boundary | `lifetime` | none |

The state attribute is absent when no token applies. `data-ui-activity` and `data-ui-result` are written as soon as the attachment is ready, so `idle` and `none` are explicit. No compatibility aliases are required: no existing Keel CSS keys off pending or pressed attributes on buttons (`.ui-button`, `disabled` and `aria-disabled` remain host-owned). The extension attributes in `STATE_EXTENSIONS` are not used, so no registry change is needed.

## Style ownership

None. The controller writes no inline style (no `life.style` call), no `class`, no colour, font or border. The spec declares `styleOwnership: []`. The hover, focus and pending appearances are host CSS keyed to `:hover`, `:focus-visible`, `[data-ui-activity="working"]`, `[data-ui-state~="pressed"]` and `[data-ui-state~="disabled"]`.

## Acceptance matrix

Notation. **F-EL** is the enhanced element fixture, **F-DIR** a plain native button attached through `attachButton` in the case, **F-FORM** a form with named inputs, a submit button and a text input. Cases keep a log: in element fixtures a listener on the `ui-button` pushes `press:<phase>[:<pressed>]:<pointerType>` and `action:<pointerType>` entries to `window.__log`; in direct fixtures `onPressPhase` and `onAction` push the same strings. A host `submit` listener inside the fixture calls `preventDefault()`, records `submitter` and `new FormData(form, submitter)`, and disappears with the fixture. `×2` means the case runs for both an element and a direct attachment, generating two named cases ("(ui-button)" and "(attachButton)"). "3" in the projects column means chromium, firefox and webkit. Playwright clock control (`controlledClock: true`) is used for every case, because the announcer's repeat frame must be deterministic and no case uses a real sleep. The context is created with `hasTouch: true` so touch cases can use real `tap()`.

Evidence labels: **trusted** = Playwright mouse, keyboard or touch input; **simulated** = a synthetic event (labelled in the title); **platform** = an observation of browser behaviour that the contract only records. No manual or assistive-technology evidence is claimed anywhere in this matrix.

Press logs below use `start`, `change:true`, `change:false`, `up`, `end` and `action`. Enter activates on keydown and Space on keyup, per D-006 and native behaviour.

| Requirement ID | Source / rationale | Variant, state, transition | Setup and input | Observable result | Projects | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BUTTON-001 | RAC press, D-006 | mouse | F-EL, F-DIR; `getByRole('button').click()` (trusted) | log `[start:mouse, change:true:mouse, up:mouse, end:mouse, change:false:mouse, action:mouse]`; exactly one action; no `data-ui-state` left | 3 | 2 | `BUTTON-001 mouse click gives one action after the full press sequence` |
| BUTTON-001 | RAC press, D-006 | Enter | focused button, `keyboard.press('Enter')` | `[start:keyboard, change:true, action:keyboard, up, end, change:false]` (activation on keydown) | 3 | 2 | `BUTTON-001 Enter gives one action on keydown` |
| BUTTON-001 | RAC press | Space | focused button, `keyboard.press('Space')` | no action after keydown; `[start, change:true, up, end, change:false, action:keyboard]` after keyup | 3 | 2 | `BUTTON-001 Space gives one action on keyup` |
| BUTTON-001 | RAC touch | touch | `locator.tap()` in a `hasTouch` context | log ends in `action:touch`; start/up/end labelled `touch`; one action. Emulated touch, not a device. | 3 | 2 | `BUTTON-001 touch tap gives one action labelled touch` |
| BUTTON-001 | native click authority | programmatic | `button.click()` via `evaluate` | `[action:virtual]` only, no press phases | 3 | 2 | `BUTTON-001 programmatic click gives one virtual action` |
| BUTTON-001 | native label activation | label | `<label for="b">` clicked | one `action:virtual` (browser-synthesised click), the button's own press phases absent | 3 | 1 | `BUTTON-001 label activation gives one virtual action` |
| BUTTON-001 | Enter repeat, D-006 | held Enter | `keyboard.down('Enter')` three times (trusted auto-repeat), `keyboard.up` | exactly one `start`, one `end`, one action | 3 | 1 | `BUTTON-001 held Enter activates once` |
| BUTTON-001 | native Space | held Space | `keyboard.down('Space')` three times, then `up` | one action, delivered on release | 3 | 1 | `BUTTON-001 held Space activates once on release` |
| BUTTON-001 | native scrolling | page taller than viewport (plain paragraphs, no CSS) | focus button, press Space, press Enter | `window.scrollY` is unchanged. Platform observation. | 3 | 1 | `BUTTON-001 Space and Enter do not scroll the page` |
| BUTTON-001 | native primary-button rule | secondary and middle mouse | `click({button:'right'})`, `click({button:'middle'})` | no press phases, no action | 3 | 1 | `BUTTON-001 secondary and middle mouse buttons do not activate` |
| BUTTON-001 | repeated activation | double click | `dblclick()` | two press sequences, two actions | 3 | 1 | `BUTTON-001 double click gives two actions` |
| BUTTON-001 | RAC modifiers | Shift, Control, Meta click | `click({modifiers:['Shift']})` etc. | one action each; phase details carry the matching modifier boolean; `originalEvent` has it too | 3 | 1 | `BUTTON-001 modifier clicks give one action with modifier flags` |
| BUTTON-002 | RAC press departure | leave, re-enter, release inside | `mouse.move`, `down`, move out, move back in, `up` | `[start, change:true, change:false, change:true, up, end, change:false, action]`; `data-ui-state~="pressed"` observed absent while outside and present on re-entry | 3 | 2 | `BUTTON-002 leaving and re-entering before release still activates` |
| BUTTON-002 | RAC press departure | release outside | `down` inside, move out, `up` | `[start, change:true, change:false, end]`; no `up`, no action; token cleared | 3 | 2 | `BUTTON-002 release outside the button cancels activation` |
| BUTTON-002 | RAC onPressUp | begun elsewhere, released over the button | `mouse.down` on the before-fixture sentinel, move onto button, `up` | `[up:mouse]`; no `start`, no `end`, no action (the browser sends no click to the button) | 3 | 1 | `BUTTON-002 press begun elsewhere reports up only` |
| BUTTON-002 | pointer cancel | touch cancel (simulated) | dispatch `pointerdown` then `pointercancel` (touch, primary) | `[start:touch, change:true, end, change:false]`; no action | 3 | 1 | `BUTTON-002 simulated touch pointercancel ends the press without activating` |
| BUTTON-002 | pointer cancel | mouse cancel (simulated) | dispatch `pointercancel` after a trusted `mouse.down` | press ends; later `mouse.up` produces no action | 3 | 1 | `BUTTON-002 simulated mouse pointercancel ends the press` |
| BUTTON-002 | pen label | pen (simulated) | dispatch pen `pointerdown`/`pointerup` | phases labelled `pen`; no action because no native click is generated. Simulation, not a pen. | 3 | 1 | `BUTTON-002 simulated pen press is labelled pen` |
| BUTTON-002 | secondary pointer | non-primary (simulated) | dispatch `pointerdown` with `isPrimary:false` | no phases | 3 | 1 | `BUTTON-002 simulated non-primary pointer is ignored` |
| BUTTON-002 | keyboard cancel | Space then blur | `keyboard.down('Space')`, `evaluate` moves focus away, `keyboard.up('Space')` | `[start, change:true, end, change:false]`; no action; token cleared | 3 | 1 | `BUTTON-002 blur during a Space press cancels it` |
| BUTTON-003 | pending during press | pending while mouse held | `mouse.down`, set pending (attribute / `update`), `mouse.up` | `end` and `change:false` at the moment pending applies; later no `up`, no action; submit button does not submit; focus unchanged | 3 | 2 | `BUTTON-003 pending applied during a mouse press prevents activation` |
| BUTTON-003 | disabled during press | native `disabled` set while mouse held | `mouse.down`, `evaluate` sets `disabled`, `mouse.up` | press ended by the observer; no action; token `disabled` set | 3 | 2 | `BUTTON-003 disabled applied during a mouse press prevents activation` |
| BUTTON-003 | pending during key press | pending while Space held | `keyboard.down('Space')`, set pending, `keyboard.up('Space')` | press ended; no action, no submit | 3 | 1 | `BUTTON-003 pending applied during a Space press prevents activation` |
| BUTTON-003 | pending key | Enter on pending button | pending button focused, Enter | no phases, no action, no submit; still focused | 3 | 2 | `BUTTON-003 Enter on a pending button does nothing and keeps focus` |
| BUTTON-003 | discoverable while pending | focus retention and Tab order | focus button, set pending; also tab from the before-fixture sentinel | `toBeFocused()` still; Tab from the sentinel lands on it; `getByRole('button', {name})` finds it; `aria-disabled="true"`; no `tabindex` added | 3 | 1 | `BUTTON-003 pending button keeps focus and stays in the tab order` |
| BUTTON-003 | pending pointer | click on pending | trusted click | no phases, no action | 3 | 2 | `BUTTON-003 clicking a pending button does nothing` |
| BUTTON-003 | disabled | native disabled | click, Tab, focus attempt | no phases, no action; Tab skips it; `focus()` does not focus it; token `disabled` | 3 | 2 | `BUTTON-003 disabled button is inert and skipped by Tab` |
| BUTTON-003 | pending cleared mid press | pointerdown while pending, cleared before release | pending; `mouse.down`; remove pending; `mouse.up` | `[up:mouse, action:mouse]`: no `start` (press was rejected), but the native click is the authority and is now permitted. Recorded consequence (O-6). | 3 | 1 | `BUTTON-003 press begun while pending but released after it clears still activates` |
| BUTTON-004 | native submit | submit button | F-FORM, click | one `submit`; `event.submitter` is the button; `FormData(form, submitter)` has the form entries plus `intent=save`; log order `action` before `submit` | 3 | 2 | `BUTTON-004 submit button keeps submitter name and value` |
| BUTTON-004 | native submit | several submit buttons | two submit buttons with different name/value | each click submits only its own pair | 3 | 1 | `BUTTON-004 each submit button contributes only its own entry` |
| BUTTON-004 | native reset | reset button | change input, click reset | input restored; no `submit`; one action | 3 | 2 | `BUTTON-004 reset button resets the form without submitting` |
| BUTTON-004 | native type | `type="button"` | click inside form | neither `submit` nor reset; one action | 3 | 2 | `BUTTON-004 ordinary button does not submit` |
| BUTTON-004 | source default (O-1) | `type` omitted | F-FORM without `type`, click | the browser's default applies: it submits. Controller does not write `type`. | 3 | 1 | `BUTTON-004 omitted type keeps the native submit default` |
| BUTTON-004 | external association | `form="f1"` outside the form | click | the associated form submits, `submitter` is the button, entry present | 3 | 1 | `BUTTON-004 button associated with an external form submits it` |
| BUTTON-004 | submission overrides | `formaction`, `formmethod`, `formenctype`, `formtarget`, `formnovalidate` | attributes on the button; click with an invalid required input | attributes unchanged after attach; `submitter.formAction`, `formMethod`, `formEnctype`, `formTarget` read back as written; with `formnovalidate` the form submits; without it the browser blocks submission and the input fires `invalid` | 3 | 2 | `BUTTON-004 form overrides stay native` |
| BUTTON-004 | disabled submit | `disabled` | click, `requestSubmit` not used | no `submit`, no action | 3 | 1 | `BUTTON-004 disabled submit button does not submit` |
| BUTTON-004 | pending submit | pending, click | click while pending, then clear and click | first click: no `submit`, `defaultPrevented` true; after clearing: one `submit` | 3 | 2 | `BUTTON-004 pending submit button does not submit` |
| BUTTON-004 | implicit submission | pending, Enter in text input | focus a text input, Enter | no `submit`; with the button not pending: exactly one `submit` and exactly one `action:virtual` | 3 | 2 | `BUTTON-004 implicit submission follows the pending state` |
| BUTTON-004 | pending reset | pending reset button | change input, click reset | input not reset | 3 | 1 | `BUTTON-004 pending reset button does not reset` |
| BUTTON-004 | attribute ownership | enhance and destroy | snapshot all native attributes of the button before attach, after attach, after destroy | `type`, `name`, `value`, `form`, `form*`, `id`, `class`, `aria-label` byte-identical throughout | 3 | 1 | `BUTTON-004 controller never writes native form attributes` |
| BUTTON-004 | native invoker | `popovertarget` | enabled click toggles the popover; pending click does not; cleanup hides it | popover state follows the above | 3 | 1 | `BUTTON-004 popover invoker follows the cancelled click while pending` |
| BUTTON-005 | focus policy matrix | `autoFocus` × `excludeFromTabOrder` × `preventFocusOnPress` × {enabled, disabled, pending} (F-EL, generated) | mount with attributes; inspect; Tab from before-fixture sentinel; `focus()` command; mouse click from the sentinel; focus then Enter | after mount focused iff `autoFocus` and not disabled; `tabindex="-1"` iff excluded; Tab lands on the button iff not excluded and not disabled, else on the after-fixture sentinel; `focus()` focuses it unless disabled (excluded and pending still focusable); mouse click moves focus iff not `preventFocusOnPress` and not disabled and engine is not WebKit (D-017, asserted for WebKit as "focus stays"); Enter gives one action when enabled, none when pending, and cannot be tried when disabled | 3 | 24 | `BUTTON-005 focus policy autoFocus=<a> excludeFromTabOrder=<e> preventFocusOnPress=<p> state=<s>` |
| BUTTON-005 | direct options | each policy through `attachButton` | three cases: `autoFocus`, `excludeFromTabOrder`, `preventFocusOnPress` | same observable results as the element for that policy | 3 | 3 | `BUTTON-005 attachButton honours <policy>` |
| BUTTON-005 | autoFocus timing | once only | `update({autoFocus:true})` on a mounted button; reconnect the same element; mount a fresh element | no focus move on update; no refocus on reconnect; the fresh element focuses | 3 | 3 | `BUTTON-005 autoFocus applies only to a newly created attachment` |
| BUTTON-005 | tabindex ownership | host value, update, host edit | button with `tabindex="3"`; and one without; `update` toggles `excludeFromTabOrder` | host value restored when off; attribute removed when absent originally; a host edit made after the last accepted step survives destroy | 3 | 2 | `BUTTON-005 excludeFromTabOrder restores the host tabindex` |
| BUTTON-005 | preventFocusOnPress activation | pointer activation still works | click with `preventFocusOnPress` | one action; keyboard Enter after programmatic focus also one action | 3 | 1 | `BUTTON-005 preventFocusOnPress still activates` |
| BUTTON-006 | success | pending then success | action handler sets pending, resolves a host deferred, sets `result="success"`, clears pending | `idle/none` → `working/none` (aria-disabled true) → `idle/success`; no success shown before the host sets it | 3 | 2 | `BUTTON-006 host success is projected independently of activity` |
| BUTTON-006 | error | pending then error | as above with `result="error"` | `idle/error` | 3 | 1 | `BUTTON-006 host error is projected` |
| BUTTON-006 | cancelled | pending then cancelled | as above with `result="cancelled"` | `idle/cancelled` | 3 | 1 | `BUTTON-006 host cancellation is projected` |
| BUTTON-006 | no invented outcome | handler returns, promise resolves, host does nothing | activate with a handler that resolves a promise but never touches `pending` or `result` | `idle/none` throughout | 3 | 1 | `BUTTON-006 a resolved handler never invents success` |
| BUTTON-006 | new operation resets | result then new pending | `result="error"`, set pending | `working/none` while pending; clearing pending with the host `result` still `error` shows `error` again (the projection is derived from host input); the host clears it by setting `none` | 3 | 1 | `BUTTON-006 a new operation projects result none` |
| BUTTON-006 | result during pending | supplied in the same snapshot | `update({pending:true, result:'success'})` | `working/none`; `idle/success` once pending clears | 3 | 1 | `BUTTON-006 result is withheld while pending` |
| BUTTON-006 | repeats while pending | host deferred pending | click, click again while pending, resolve, click again | actions: 1, still 1, then 2 | 3 | 1 | `BUTTON-006 repeated activation is ignored while pending` |
| BUTTON-006 | aria-disabled ownership | host `aria-disabled` absent, `"false"`, `"true"` (generated) | enter and leave pending; third variant also edits the attribute during pending | original restored (removed, `"false"`, `"true"`); a host edit made during pending is left alone when pending ends | 3 | 3 | `BUTTON-006 pending restores host aria-disabled (<initial>)` |
| BUTTON-006 | invalid result | `.options` and attribute | `.options = {result:'done'}`; separately `result="done"` as an attribute | the setter throws `TypeError` and the projection is unchanged; the attribute is ignored (treated as `none`) | 3 | 2 | `BUTTON-006 invalid result values are rejected` |
| BUTTON-007 | markup initialisation | innerHTML, no stylesheet | F-EL via `suite.mount` | `data-ui-ready="true"`; `getByRole('button', {name:'Save'})`; label, `aria-describedby` relationships untouched; no data attributes on the host except readiness and `data-ui-root` | 3 | 1 | `BUTTON-007 markup initialises without a stylesheet` |
| BUTTON-007 | level 1 | native only | `<button>` with no wrapper, no import used for it | role, name, click, submit work; no `data-ui-*` on it | 3 | 1 | `BUTTON-007 a plain native button needs no enhancement` |
| BUTTON-007 | late part | wrapper without a button | mount `<ui-button>` empty; then append the button | `data-ui-ready="false"` then `"true"`; the button activates once after attach | 3 | 1 | `BUTTON-007 element waits for its button part` |
| BUTTON-007 | duplicate part | two button parts | mount with two; consume the reported error; remove one | error matches `/Expected one button part/`; ready false; after removal ready true | 3 | 1 | `BUTTON-007 duplicate button parts are reported` |
| BUTTON-007 | wrong element | `data-ui-part="button"` on a `<div>` | mount; consume error | `TypeError` reported; ready false | 3 | 1 | `BUTTON-007 a non-button part is reported` |
| BUTTON-007 | pre-upgrade `.options` | reserved unregistered tag | create `ui-button-pre-1` elements, assign `.options = {pending:true}`, then register a subclass of the exported class | recovered: `aria-disabled="true"`, `working`, activation suppressed | 3 | 1 | `BUTTON-007 options assigned before upgrade are recovered` |
| BUTTON-007 | pre-upgrade attributes | reserved tag with `pending` | attributes present before upgrade | same as above | 3 | 1 | `BUTTON-007 attributes present before upgrade are honoured` |
| BUTTON-007 | precedence | explicit over attribute over default | `.options={pending:false}` with attribute `pending`; then toggle the attribute; then new `.options` omitting a field | explicit wins at first attach; a later attribute change updates the field; a new snapshot's omitted fields fall back to the attribute then the default | 3 | 2 | `BUTTON-007 options precedence follows the element base` |
| BUTTON-007 | semantics preserved | naming relationships | `aria-label`, `aria-labelledby`, `aria-describedby` on the button; label via `<label for>` | attributes unchanged after attach and after pending; accessible name stable | 3 | 1 | `BUTTON-007 accessible name and relationships are untouched` |
| BUTTON-008 | complete snapshot | direct update | set every option, then `update({})` | pending, result, labels, `excludeFromTabOrder`, `preventFocusOnPress` back to defaults; `aria-disabled` and `tabindex` restored; press behaviour back to default; old callbacks gone | 3 | 1 | `BUTTON-008 update replaces the complete snapshot` |
| BUTTON-008 | element options | `.options` replacement | assign two successive objects | fields from the first that the second omits disappear | 3 | 1 | `BUTTON-008 element options replacement drops stale fields` |
| BUTTON-008 | callbacks | replaced | `update({onAction: b})` after `a` | only `b` runs; one call per activation | 3 | 1 | `BUTTON-008 replaced callbacks no longer run` |
| BUTTON-008 | part replacement | replace the native button | remove the button part, insert a new one | old button's owned attributes restored; new button works with exactly one action; old button inert; ready true again | 3 | 1 | `BUTTON-008 replacing the button part reattaches` |
| BUTTON-008 | status replacement | add, move and remove status | insert status, replace it, remove it | announcements follow the current region; the previous region's role and text are restored or cleared | 3 | 1 | `BUTTON-008 adding and removing the status part reattaches` |
| BUTTON-008 | unrelated update mid-press | label update during a press | `mouse.down`, `update({pendingLabel:'x'})`, `mouse.up` | the press continues; one action | 3 | 1 | `BUTTON-008 an unrelated update does not interrupt a press` |
| BUTTON-008 | invalid update | direct | `update({pending:'yes'})` | `TypeError`; previous snapshot still in force | 3 | 1 | `BUTTON-008 an invalid update leaves the snapshot unchanged` |
| BUTTON-008 | fixed identities | `status` changed in `update` | `update({status:other})` | `TypeError`; announcer unchanged | 3 | 1 | `BUTTON-008 status identity cannot change during an attachment` |
| BUTTON-008 | host content mutation | text change inside the button during activation | mutate text in the same task as a click | one action, no duplicate from reconciliation | 3 | 1 | `BUTTON-008 content mutation does not duplicate an activation` |
| BUTTON-009 | not applicable | no value channel | recorded reason in this contract: the button has no value, no request protocol, no controlled mode | n/a | n/a | 0 | n/a |
| BUTTON-009 | negative | options changes emit nothing | `update` with pending, result, labels; set and remove attributes | no `ui-action`, no `ui-press`, no other `ui-*` event | 3 | 2 | `BUTTON-009 option updates emit no event` |
| BUTTON-009 | negative | event vocabulary | full interaction under capture listeners for every registered `ui-*` name | only `ui-action` and `ui-press` are ever dispatched | 3 | 1 | `BUTTON-009 only ui-action and ui-press are dispatched` |
| BUTTON-010 | disconnect during press | mouse | `mouse.down`, `element.remove()`, `mouse.up` over the old place | no events at all after removal (no `end`, no action); ledger at baseline; `lateCallbacks` unchanged | 3 | 1 | `BUTTON-010 removal during a mouse press leaves nothing behind` |
| BUTTON-010 | disconnect during press | keyboard | `keyboard.down('Space')`, remove, `keyboard.up('Space')` | no events; baseline | 3 | 1 | `BUTTON-010 removal during a Space press leaves nothing behind` |
| BUTTON-010 | reconnect | same element | remove then append the same `ui-button` | `data-ui-ready` false then true; a click gives one action and one full phase sequence; no resurrected press | 3 | 1 | `BUTTON-010 reconnected element works from a clean state` |
| BUTTON-010 | stale host completion | removal then promise resolves | host deferred; activate; replace the fixture with the same ids; resolve the old promise to set `result` and clear pending on the old element | the new instance stays `idle/none`; old element's property updates throw nothing | 3 | 1 | `BUTTON-010 a late host completion cannot affect a replacement` |
| BUTTON-010 | stale target | old button after replacement | keep the old button node, replace fixture, `old.click()` and dispatch events on it | nothing logged by the new instance; no late callbacks | 3 | 1 | `BUTTON-010 an old target cannot reach a new instance` |
| BUTTON-010 | pending across reconnect | detach while pending | pending, remove, append | pending still applied on reattach (`aria-disabled`, working, click suppressed) with no announcement | 3 | 1 | `BUTTON-010 pending survives reconnection` |
| BUTTON-010 | timers and frames | announcer repeat frame | focused pending cycle with identical label, remove before the frame, `suite.advance(100)` | no late text in the replacement; frames and timers back to zero | 3 | 1 | `BUTTON-010 a scheduled announcement does not outlive removal` |
| BUTTON-010 | direct destroy | idempotence | `destroy()` twice, then `update`, `refresh`, `focus` on the dead handle; re-attach the same button | no throw; attributes restored; no events; new attachment works | 3 | 1 | `BUTTON-010 destroy is idempotent and inert afterwards` |
| BUTTON-010 | reentrancy | destroy and update inside `onAction` | `onAction` calls `handle.destroy()`; another case calls `handle.update({pending:true})` | exactly one action; state consistent; resources released / pending applied after the callback returns | 3 | 2 | `BUTTON-010 <destroy\|update> inside onAction is safe` |
| BUTTON-010 | adoption | into an iframe document | move the element into a same-origin iframe's body; click there; then remove the iframe | works in the new document; baseline afterwards. Platform behaviour of custom-element adoption is recorded per engine. | 3 | 1 | `BUTTON-010 adoption into another document reattaches` |
| BUTTON-011 | two instances | independent | two `ui-button`s; pending on one | the other still activates; actions and press logs attributed to the right host; focus belongs to the clicked one | 3 | 1 | `BUTTON-011 two instances stay independent` |
| BUTTON-011 | nested composition | inner wrapper inside outer wrapper (outside the outer native button) | click each | outer ready, no duplicate-part error; inner events bubble to the outer host with `target` the inner host; outer's own callbacks are not invoked for the inner; removing the inner leaves the outer working | 3 | 1 | `BUTTON-011 nested wrappers keep separate parts and events` |
| BUTTON-011 | restoration | host edits after the last write survive destroy | for each of `aria-disabled`, `tabindex`, `data-ui-activity`, `data-ui-result`, `data-ui-state`: attach, host changes it, destroy (direct) | the host value survives; unchanged fields are restored | 3 | 5 | `BUTTON-011 destroy keeps a later host write to <attribute>` |
| BUTTON-011 | original values | host-authored initial values | `aria-disabled="false"`, `tabindex="4"`, `data-ui-state="x"` before attach | after attach, pending, excluded and destroy the originals are back | 3 | 1 | `BUTTON-011 destroy restores original host attributes` |
| BUTTON-011 | focus ownership | two buttons | focus one, update the other | focus does not move | 3 | 1 | `BUTTON-011 focus stays with the focused instance` |
| BUTTON-012 | repeat and order | three scenarios (pending form, direct, nested) | run A, B, C, then C, B, A, then A, B, C again on the same page with `suite.mount` between each | ledger at baseline after each unmount; `lateCallbacks` unchanged across the whole run; each scenario's observable results identical on every pass | 3 | 1 | `BUTTON-012 scenarios repeat and reorder without drift` |
| BUTTON-012 | leak regression | cycles | five mount/exercise/unmount cycles of element and direct fixtures | `resourceSnapshot().totals` equal after the first and after the fifth cycle; diagnostics `detail` empty | 3 | 1 | `BUTTON-012 repeated cycles leave no residue` |
| BUTTON-101 | defaults | element and direct | attach with no options | button: `data-ui-activity="idle"`, `data-ui-result="none"`, no `data-ui-state`; host (element) `data-ui-ready="true"`; direct: no `data-ui-ready` anywhere | 3 | 2 | `BUTTON-101 defaults after attachment` |
| BUTTON-101 | disabled token | native attribute both ways | set and remove `disabled` on a mounted button | `data-ui-state~="disabled"` present then absent (observer path, no `refresh`) | 3 | 2 | `BUTTON-101 disabled token follows the native attribute` |
| BUTTON-101 | pressed token | timeline | mouse down inside, move out, back in, up; keyboard Space down and up | `pressed` present exactly during the intervals implied by the `change` phases | 3 | 2 | `BUTTON-101 pressed token follows the press` |
| BUTTON-101 | combined | disabled and pending | native disabled plus pending | `data-ui-activity="working"` and token `disabled` together; nothing activates | 3 | 1 | `BUTTON-101 pending and disabled are separate facts` |
| BUTTON-101 | subjects | where projections go | full interaction, then inspect | `data-ui-activity`, `data-ui-result`, `data-ui-state` only on the button; host has only `data-ui-ready` and `data-ui-root`; no `style` attribute and no `class` written by the controller | 3 | 1 | `BUTTON-101 projections are written only to their subject` |
| BUTTON-101 | readiness | serialisation | observe the host while waiting, ready, failed (duplicate part), detached | exact strings `"false"`, `"true"`, `"false"`, `"false"`; selectors `[data-ui-ready="true"]` match | 3 | 1 | `BUTTON-101 readiness uses exact string values` |
| BUTTON-102 | invalid attach | root not connected | `attachButton(detachedButton)` | `Error`, ledger baseline | 3 | 1 | `BUTTON-102 attaching a detached root throws and leaks nothing` |
| BUTTON-102 | invalid attach | root without a button part | `attachButton(div)` | `Error` ("Expected one button part") | 3 | 1 | `BUTTON-102 a wrapper without a button part throws` |
| BUTTON-102 | invalid attach | two button parts | wrapper with two | `Error` | 3 | 1 | `BUTTON-102 a wrapper with two button parts throws` |
| BUTTON-102 | invalid attach | part not a button | wrapper with `<div data-ui-part="button">` | `TypeError` | 3 | 1 | `BUTTON-102 a non-button part throws` |
| BUTTON-102 | duplicate attachment | same button twice; button inside a live `ui-button` | attach twice; attach the inner button while the wrapper is attached | `Error` ("already attached") in both; first attachment unaffected | 3 | 2 | `BUTTON-102 a button can only be attached once` |
| BUTTON-102 | option types | wrong types | `pending:'yes'`, `result:'done'`, `pendingLabel:1`, `onAction:'x'`, `autoFocus:1` | `TypeError` each; nothing written; ledger baseline | 3 | 5 | `BUTTON-102 invalid option <name> throws` |
| BUTTON-102 | status placement | invalid regions | `status` inside the button; `status` not an element | `TypeError` | 3 | 2 | `BUTTON-102 an invalid status region throws` |
| BUTTON-103 | announcement | focused pending cycle | status part, labels, button focused; set pending then clear | region text `Saving` then `Saved`; `role="alert"`, `aria-live="assertive"`, `aria-atomic="true"` on the region; semantic pending state present at the same time | 3 | 1 | `BUTTON-103 pending changes are announced while focused` |
| BUTTON-103 | not focused | focus elsewhere | same without focus | region stays empty | 3 | 1 | `BUTTON-103 nothing is announced when the button is not focused` |
| BUTTON-103 | repeat | identical message twice | two pending cycles; `suite.advance(16)` | region is cleared, then rewritten with the same text in the next frame | 3 | 1 | `BUTTON-103 a repeated message is announced again` |
| BUTTON-103 | silence | labels without a region, region without labels | both fixtures | no error; region empty in the second | 3 | 2 | `BUTTON-103 missing labels or region are tolerated` |
| BUTTON-103 | clean-up | destroy | destroy while the region holds our text; and while the host has replaced the text | our text cleared and `role`/`aria-live`/`aria-atomic` restored; a host-replaced text survives | 3 | 2 | `BUTTON-103 destroy cleans the region only when it still owns it` |
| BUTTON-103 | indicator and timing | host-delayed indicator | indicator content inside the button hidden by the host for 1000 ms (controlled clock); set pending | `aria-disabled="true"` and the announcement exist immediately; the button's content subtree is byte-identical before, during and after pending | 3 | 1 | `BUTTON-103 semantic pending state does not wait for the indicator` |
| BUTTON-104 | `ui-action` | shape | one activation | `bubbles`, `composed`, not `cancelable`; `target` is the host; `detail` is `{id, pointerType, originalEvent}` with a `MouseEvent`; `id` equals the button's `id` or null; exactly one | 3 | 1 | `BUTTON-104 ui-action has the declared shape` |
| BUTTON-104 | `ui-press` | shape | one press | five events with `detail.phase` values in order; `change` has boolean `pressed`; `bubbles`, `composed`, not cancelable; modifiers booleans | 3 | 1 | `BUTTON-104 ui-press has the declared shape` |
| BUTTON-104 | direct callbacks | parity | same interaction with `onAction`/`onPressPhase` | callbacks receive equal details; no DOM `ui-*` event is dispatched by a direct attachment | 3 | 1 | `BUTTON-104 direct callbacks match the element events` |
| BUTTON-105 | listener failure | element | a `ui-action` listener throws; consume the reported error; activate again | machine unaffected; second activation reports one more action | 3 | 1 | `BUTTON-105 a throwing ui-action listener does not corrupt state` |
| BUTTON-105 | callback failure | direct | `onAction` throws; consume the error; activate again | state `idle`, resources intact, second activation works | 3 | 1 | `BUTTON-105 a throwing callback does not corrupt state` |
| BUTTON-106 | suppression | pending click event | ancestor listeners (capture and bubble) and `defaultPrevented` | capture-phase ancestor sees the click, bubble-phase ancestor does not, `defaultPrevented` is true | 3 | 1 | `BUTTON-106 a pending click is cancelled and stopped` |
| BUTTON-106 | listener order | host listener before and after attach | a host listener on the button added before `attachButton`, one added after | the earlier one still runs while pending; the later one does not (P-4) | 3 | 1 | `BUTTON-106 only listeners registered before the controller still see a pending click` |
| BUTTON-106 | other host handlers | pointer and key listeners | host `pointerdown`, `keydown` listeners while pending | still invoked (the controller suppresses activation, not events) | 3 | 1 | `BUTTON-106 pending suppresses activation, not host listeners` |
| BUTTON-107 | hover and focus | native | pending button; `mouse.move` over it; Tab to it | `:hover` matches and `:focus-visible` matches while pending; native `focus`/`blur` events reach host listeners (P-2) | 3 | 2 | `BUTTON-107 hover and focus stay native while pending` |
| BUTTON-108 | focus command | element and direct | `element.focus()`, `handle.focus()` | native button focused | 3 | 2 | `BUTTON-108 focus command focuses the native button` |
| BUTTON-108 | focus command | disabled and dead | disabled button; unready element; destroyed handle | no focus, no throw | 3 | 2 | `BUTTON-108 focus command is a safe no-op when it cannot apply` |
| BUTTON-109 | registration | idempotent and conflicting | import the module again; register a different class for `ui-button` | import is safe; the conflicting `register` throws "incompatible definition" | 3 | 1 | `BUTTON-109 registration is idempotent and conflicts fail clearly` |
| BUTTON-109 | no DOM at import | module worker | `new Worker('/build/behaviours/button.js', {type:'module'})` | worker loads without a `ReferenceError`; the module has no top-level `window`, `document` or `HTMLElement`. Real evidence for the behaviour entry as built. | 3 | 1 | `BUTTON-109 the behaviour module imports without a DOM` |
| BUTTON-110 | ancestor disabled | `fieldset disabled` ancestor | mount inside `<fieldset disabled>` | token `disabled` at attach; no phases, no action on click | 3 | 1 | `BUTTON-110 a disabled fieldset ancestor disables the button` |
| BUTTON-110 | ancestor disabled | toggled later | remove `disabled` from the fieldset; before and after `element.refresh()` | token stays stale until `refresh()` (documented limitation), then clears | 3 | 1 | `BUTTON-110 refresh picks up an ancestor fieldset change` |
| BUTTON-110 | ancestor disabled | pointer sync | remove `disabled` from the fieldset; click without calling `refresh()` | the press-start observation reads `:disabled`, so the click activates once with full phases | 3 | 1 | `BUTTON-110 a press start re-reads the native disabled state` |

## Assignment boundary

- Allowed paths: `packages/design-system/src/behaviours/button/`, `packages/design-system/src/elements/button.ts`, `packages/design-system/tests/browser/button.spec.js`, `packages/design-system/docs/components/button.md`, `packages/design-system/docs/implementation/contracts/button.md`, `packages/design-system/docs/implementation/reports/button.json`.
- Forbidden shared paths: as listed in `assignments-button.json` (`internal/`, `elements/base.ts`, `tests/browser/support/`, package and config files, `src/index.ts`, other files under `docs/implementation/`).
- One browser test file: `tests/browser/button.spec.js`, using `componentFile` with `entry: '/build/elements/button.js'`, `tags: ['ui-button']`, `controlledClock: true`, `styleOwnership: []`, `verifyReleased: expectReleased`, `contextOptions: { hasTouch: true }`. Direct-attachment cases import `/build/behaviours/button.js` in the page.
- Commands (from the worktree, after the `node_modules` symlink): from `packages/design-system`, `npm run build:browser`, then `KEEL_TEST_PORT=43202 KEEL_TEST_OUTPUT=test-results/button npx playwright test -c playwright.config.js tests/browser/button.spec.js --workers=1 --project=chromium`, then the same without `--project`, plus `npx tsc -p tsconfig.json --noEmit` and the Biome command from conventions section 10. Browser projects: `chromium`, `firefox`, `webkit`.
- Documentation output: `packages/design-system/docs/components/button.md` (public contract in prose with the three markup examples above) and the worker report JSON.
- Blocked dependencies: none expected. Contract issues O-1 to O-6 and proposed differences P-1 to P-5 below need an orchestrator answer before the contract is frozen; none requires a shared-file change.

## Differences and approval

Nothing below is approved. Authority for every row is "pending orchestrator".

### Source facts relied on

These were read from `Button.tsx` and `useButton.ts` at the pinned commit through a summarising fetch, not copied verbatim, so the orchestrator may want to spot-check the quoted behaviour: pending (a) clears every `on*` handler except focus/blur and pointer/mouse enter, leave, over and out, which also removes the press handlers; (b) disables hover tracking; (c) writes `aria-disabled="true"`; (d) changes `type="submit"` to `type="button"`; (e) announces assertively only when the button has focus and pending changes in either direction; (f) writes `data-pending`, and suppresses `data-pressed` while pending; (g) does not set `data-disabled`. `useButton` defaults `type` to `button`, passes the `form*`, `name` and `value` props straight through, and uses native `disabled` for native buttons without computing `aria-disabled`. The slice's `Button.tsx` has no progress-indicator delay of its own; any delay belongs to the child indicator, which is why the appearance delay in this contract is host-owned.

### Differences from React Aria

| ID | Source behaviour | Keel behaviour | Reason | Affected requirements |
| --- | --- | --- | --- | --- |
| P-1 | `PressEvent` has `x`, `y`, `key`, `continuePropagation()`, `target`; `onPress` fires on keyup for Enter | `ui-press`/`ui-action` details have no `x`/`y`/`key`/`continuePropagation`. Events bubble normally. `key` is readable from `originalEvent` for keyboard activations. Enter activates on keydown (D-006, already recorded). | The shared press service does not carry coordinates or keys, and the native click is the authority. Adding them is a shared-service change (see O-2). | BUTTON-001, 002, 104 |
| P-2 | Pending disables hover handling and `data-hovered`; hover callbacks are part of the API | No hover API. `:hover` and host hover listeners keep working while pending. | K03 is not assigned to this family; browser pseudo-classes cover appearance; hosts can key off `data-ui-activity`. | BUTTON-107 |
| P-3 | While pending React Aria rewrites `type="submit"` to `type="button"` to block implicit submission | The controller never rewrites `type`. Pending cancels the synthesised click instead, which stops implicit submission and the popover/command invokers as well. | Writing `type` would flip form behaviour on upgrade and race with the pre-upgrade window. | BUTTON-004, 106 |
| P-4 | Pending removes every `on*` handler on the button except focus and hover | Pending stops the native click (default prevented, `stopImmediatePropagation`) at the controller's listener. Host listeners registered on the same button *before* the controller attached still run; later ones and all bubble-phase ancestors do not. Pointer, mouse, key and touch listeners are untouched. | The platform has no handler table to filter; the click is the single activation authority (D-006). | BUTTON-106 |
| P-5 | Pending is announced with a built-in localised message through the shared announcer, only while focused | Announcement is optional and host-worded (`pendingLabel`, `settledLabel`) through a host-supplied status part; semantic `aria-disabled="true"` is always written. Only while the button is focused (same as the source). | D-005 forbids injected regions; the library has no message catalogue. | BUTTON-103 |

### Decisions and proposals needing the orchestrator

| ID | Item | My recommendation | If rejected, what changes |
| --- | --- | --- | --- |
| O-1 | The brief says the enhanced button defaults `type` to `button` (source default). I propose the controller does not write `type` at all: the host writes `type="button"` explicitly (every example does), and an omitted `type` keeps the native submit default. | Do not rewrite `type`. A write on upgrade would turn a submit button into a button after the first paint and would differ before and after upgrade, and `type` is a native attribute the host owns. | The controller captures `type` before first write and writes `"button"` when the attribute is absent, restoring on destroy. Cases `BUTTON-004 omitted type…` and `BUTTON-004 controller never writes native form attributes` change their expectation accordingly. |
| O-2 | Shared services: no addition requested. `ui-action` and `ui-press` already exist in `UI_EVENTS`. They are dispatched from the `ui-button` host (not the native button) and bubble. If `x`, `y` or `key` on press details are wanted (P-1), `PressDetail` would need `readonly x?: number; readonly y?: number; readonly key?: string` set by `internal/press.ts`. | Do not add them now. | Press service gains the three optional fields; Button contract adds them to the detail type and one assertion to `BUTTON-104`. |
| O-3 | New public options and part for the pending announcement: `pendingLabel`, `settledLabel`, `status` and the `status` part. | Accept. They keep D-005 intact and give assistive technology the same pending message as the source without building text into the library. | Drop the announcement; keep `aria-disabled="true"` and the projection only. BUTTON-103 collapses to a case that asserts no region is written. |
| O-4 | `focus(options?)` command on the handle and element (replaces React `ref.focus()`). | Accept. A custom element wrapper otherwise cannot be focused with `element.focus()`. | Remove it and BUTTON-108; hosts focus the native button directly. |
| O-5 | The `result` option and attribute. The brief requires a result projection but names no input. | Accept the shape above: a derived projection that is `none` while pending. | Different input shape (for example an event) needs a new event name registered centrally. |
| O-6 | A press that began while pending is rejected, but if pending clears before release the native click activates (consequence of D-006). | Accept and record it. | Add a "press began while blocked" flag to the press service so the click is suppressed; shared change. |
| O-7 | `ButtonContext`, `slot`, `render`, `className`/`style` functions, `formAction` functions and React-only members are classified `integration deferred` or `appearance deferred`. | Accept. | n/a |
| O-8 | Ancestor-disabled limit: a `fieldset` ancestor change is only noticed at attach, at `refresh()` and at the next press start (BUTTON-110). | Accept; there is no browser event for an ancestor `fieldset` change and observing every ancestor would be disproportionate. | Add an observer on `closest('fieldset')` ancestors; more resources and cases. |
| O-9 | Evidence boundary. Touch is Playwright emulation; pen, `pointercancel` and non-primary pointer cases are simulated events and labelled so; no assistive-technology or physical device evidence is claimed. Programmatic submission (`requestSubmit`) is outside the pending guarantee. | Accept. | n/a |
| O-10 | The `/build/behaviours/button.js` module-worker case (BUTTON-109) assumes the browser build keeps `elements/base.ts` out of the behaviour entry's chunks. If the bundler merges them, the case will fail and expose a real packaging problem rather than a button problem. | Accept; if it fails the worker will report it as a shared-build issue. | Replace with a static import-graph check by the orchestrator. |

Counts for this draft, computed from the matrix above: 128 rows, 198 generated cases (BUTTON-001 17, 002 10, 003 13, 004 19, 005 33, 006 13, 007 10, 008 9, 009 3, 010 11, 011 9, 012 2, 101 9, 102 13, 103 8, 104 3, 105 2, 106 3, 107 2, 108 4, 109 2, 110 3). BUTTON-009 has one not-applicable row with zero cases and three negative cases.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 35afcc8. These amendments override anything above that conflicts with them.

- **A-1 (O-1, `type`).** The brief's source default applies to the enhanced button: at attach, when the native button has **no** `type` attribute, the controller writes `type="button"` (controller-owned, restored on destroy only if unchanged). An explicit host `type` (including `submit` and `reset`) is never written. Add cases: a typeless `<ui-button>` inside a form does not submit after enhancement and destroy restores the absent attribute; an explicit `type="submit"` still submits with submitter name/value. Document that hosts wanting identical pre-upgrade behaviour write `type` explicitly.
- **A-2 (O-2, P-1).** The shared press service now reports `x` and `y` (pointer position relative to the target's border box, CSS pixels) on pointer phases and `key` on keyboard phases (integration commit 35afcc8). `ui-press` details carry them. P-1 shrinks to `continuePropagation` only (events bubble normally; there is no propagation-stopping default to opt out of).
- **A-3.** O-3, O-4, O-5, O-6, O-7, O-8, O-9 and O-10 are accepted as written. O-6 and O-8 are recorded limitations; O-9 is a recorded evidence boundary.
- **A-4.** P-2 to P-5 are recorded as orchestrator-classified compatibility differences (decision ledger), not as user-approved deviations.
- **A-5.** Before implementing, merge the integration branch into your branch: `git merge --ff-only components/implementation` (your branch has no commits yet). That brings the press change.

## Orchestrator note (D-066)

The button's behaviour-neutral native-button wiring (claimed-button set, native `<button>` check, `disabled` observation, non-primary release filter, absent-only `type="button"`) moved to `src/internal/native-button.ts` (toggle-button commit `b05328b`) so toggle-button and later families share it. No button behaviour changed: every BUTTON case passed unmodified in all three engines before and after.
