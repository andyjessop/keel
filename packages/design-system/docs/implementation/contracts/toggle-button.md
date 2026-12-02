# ToggleButton implementation contract

Status: **draft for orchestrator review, revision 0, not frozen.** Drafted by the `toggle-button` worker (attempt `toggle-button-1`) in Phase A. Nothing here is implemented or tested yet. The worker cannot approve its own omissions or differences: every decision the orchestrator must make is labelled **O-n**, and every proposed difference from the React Aria source is labelled **P-n**. Both are collected in the "Decisions needed" and "Differences and approval" sections.

## 0. Decisions needed from the orchestrator

Nothing in this list blocks the drafting. Each item needs an answer before the contract can be frozen. The recommendation is the worker's, not an approved position.

| ID | Item | Recommendation | If rejected |
| --- | --- | --- | --- |
| O-1 | Reuse of the button family's native-button wiring. The toggle needs the same claimed-button set, native `disabled` observation, secondary-release filter and `type` default that `src/behaviours/button/index.ts` already implements. Reusing `attachButton` directly would expose pending, result and status API surface and write `data-ui-activity="idle"` and `data-ui-result="none"`, which are not facts about a toggle. Copying the code would be a parallel helper. | Extract the shared pieces to `src/internal/native-button.ts` (orchestrator-owned), with no behaviour change to `button`, and have both families import them. The toggle then composes `attachPress` through that module. | Toggle composes `attachButton` with `pending` permanently `false` and accepts the `idle`/`none` projections, or the orchestrator names another owner for the helper. |
| O-2 | Group item identity. The brief names an `id` option. The conventions (section 3) say collection items carry `data-ui-key`, and the native `id` is a DOM identity that the host owns. | Use `data-ui-key` on the native button as the item key. Changing it reattaches the controller (it is part of `structure()`). No `id` option. | Add an `id` option that the controller reads once, and document that it is not written to the DOM. |
| O-3 | Uncontrolled to controlled adoption. A group that takes over items which attached first has to switch their selection authority. The control mode is normally fixed for an attachment. | Allow one direction only: an `update` that supplies `selected` on an uncontrolled attachment adopts controlled mode with no request and no notification. The reverse is refused with `TypeError`. This follows the disclosure precedent (D-057). | Groups must create their items controlled from the start, and cases 003-l is removed. |
| O-4 | Initial value precedence. The brief's markup carries `aria-pressed="false"`. Should the enhancement read that attribute? | Yes, but only when neither `selected` nor `defaultSelected` (nor the `default-selected` attribute) is supplied. Precedence is then `selected` > `defaultSelected` > host `aria-pressed` (`"true"` or `"false"`) > `false`. After the first attachment the controller owns `aria-pressed`. | The host `aria-pressed` is never read; the default is `false`, and the host value is only restored on destroy. |
| O-5 | Activation event. The source's `onPress` runs after the toggle. Keel already has `ui-value-request`, which is raised once for every eligible activation. | No `ui-action` event. The request is the activation notice, and `ui-press` carries the phases. Reason union is `'press'` only. | Add `ui-action` as a non-duplicating notice, with the same one-per-activation rule. |
| O-6 | `type` handling. The source never exposes `type`, so the source toggle always submits nothing. | Follow the button precedent (A-1): write `type="button"` only when the attribute is absent, never rewrite an explicit value, and record an explicit `submit` or `reset` as a difference (P-11) with tests. | Force `type="button"` on every attachment, which rewrites host markup. Not recommended. |
| O-7 | `disabled` is native only. There is no `disabled` option. The source maps `isDisabled` onto the native attribute, so Keel observes the native attribute and never writes it, as the button family does. `readonly`, `invalid`, `required` and `pending` are not exposed by the source's toggle, so they are not Keel surfaces. | Accept. | Add a `disabled` option that the controller writes. This would make the controller an owner of a host-facing native attribute, which the button family deliberately avoided. |
| O-8 | `focus(options?)` on the handle and element, mirroring the button's O-4. The source has no equivalent, but a custom element wrapper cannot otherwise be focused. | Accept. | Hosts focus the native button directly. |
| O-9 | Capability K04 (focus observation and modality) is listed in the assignment. This family uses native `:focus` and `:focus-visible` and has no common token that needs a modality service. | Not used. No import of `modality.ts`. | Add the service only if a token needs it. |
| O-10 | Group evidence. Cases 005 and 006 need a group to exist. The `toggle-button-group` family is separate and not yet built, so the spec will use a host-owned test group that implements the group side of the contract. | Accept. The group family must re-verify cases 005 and 006 against its real implementation. | Remove 005 and 006 from this family and move them to the group contract. |
| O-11 | Projections. A toggle has no operation, so `data-ui-activity` and `data-ui-result` are not written. | Accept (the conventions say to project only applicable facts). | None. |
| O-12 | The legacy React `ToggleButton` in `src/native/controls.tsx` (prop `pressed`, class `ui-button`) is not an alias of this element and is not changed. | Accept; record as a compatibility note. | None. |

## 1. Identity and authority

| Field | Value |
| --- | --- |
| Family ID | `toggle-button` |
| Public name | ToggleButton |
| Owned parts | `ToggleButton`: the native `<button>` that carries the toggle value. The optional wrapper element `<ui-toggle-button>` is a light-DOM adapter around it. |
| Tag | `ui-toggle-button` (element adapter; the native button stays the semantic owner) |
| Contract revision | 0 (draft). Contract hash: not yet computed. |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Conventions | `packages/design-system/docs/implementation/conventions.md`, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Brief | `docs/component-kit/components/toggle-button.md`, sha256 `fe113b37da05138e0182e0e3a5ec3a8dc1ee1f136e1a038b04456ce19a2078c7` |
| Target base commit | `0707a3b798b6e99b5ec2270c60629e186b775db0` (branch `comp/toggle-button`). It includes `35afcc8`, the press `x`/`y`/`key` change. |
| Pinned Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source symbols | `ToggleButton`, `ToggleButtonProps`, `ToggleButtonRenderProps` (seed symbols). `ToggleButtonContext` is public but is React context and is classed as framework-only. `react-aria` `useToggleButton` (`AriaToggleButtonProps`, `ToggleButtonProps`), `useButton` (`AriaBaseButtonProps`, `AriaButtonProps`, `ButtonProps`), `usePress`/`PressEvents`, `HoverEvents`, `FocusableProps`, `FocusableOptions`; `react-stately` `useToggleState` (`ToggleState`). |
| Source links | [ToggleButton.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ToggleButton.tsx), [useToggleButton.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/button/useToggleButton.ts), [useToggleState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/toggle/useToggleState.ts), [useButton.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/button/useButton.ts) |
| Audit sections | "### ToggleButton and ToggleButtonGroup" (C07, C08); "### Button" for the shared press rules; "## Public DOM state vocabulary" |
| Source API slice | `packages/design-system/docs/implementation/slices/toggle-button.json` (77 records; the ToggleButton member list is in section 4) |
| Capabilities | K02 (press), K07 (controlled and uncontrolled value channel), K29 (public projection). K04 is not used (O-9). |
| Dependencies | `button` (frozen contract revision 1, integrated). The toggle uses the shared press service (`internal/press`) and the same native-button conventions the button family uses. It does not depend on `attachButton`, for the reason in O-1. |
| Integrated dependency commit | `35afcc8` (the button's freeze amendments A-1 and A-2 are in the base). |
| Group family | `toggle-button-group` is out of scope. Section 3.5 describes only what an item must expose so a group can own it later. |

### Implementation level

| Variant | Level | Mechanism |
| --- | --- | --- |
| A native `<button type="button">` with `aria-pressed` written by the host, no Keel code | 1, native primitive | The browser gives activation, focus and `disabled`. There is no value channel, no projection and no request event. The host keeps `aria-pressed` in step itself. |
| A native button enhanced with a committed boolean value, press phases, state projections and request/change events | 3, native enhancement | `attachToggleButton(root, options)`, or the `<ui-toggle-button>` element. One canonical controller, one flat machine, and the shared press service. |

Level 2 (declarative composition) is not enough, because the value must be requested and committed, and `aria-pressed` must follow the committed value. Level 4 is reserved for a group, which is a different family.

## 2. Public anatomy

### 2.1 Plain native markup

A toggle without Keel code is a button whose `aria-pressed` the host maintains:

```html
<button type="button" aria-pressed="false">Bold</button>
```

### 2.2 Enhanced markup (level 3, no JavaScript initialisation)

The native button is the only required child. It carries the part name the controller queries for. The wrapper is optional: a direct attachment can use the native button as its root.

```html
<ui-toggle-button default-selected>
  <button type="button" data-ui-part="toggle" aria-pressed="false">Bold</button>
</ui-toggle-button>
<script type="module">
  import '@keel/design-system/elements/toggle-button';
</script>
```

The host reads the committed value from the `aria-pressed` attribute, from `data-ui-state` or from the `selected` property. It listens for `ui-value-request` if it wants to refuse a change, and for `ui-value-change` once a change is committed.

### 2.3 Direct attachment (plain JavaScript)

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
// later
handle.update({ defaultSelected: false, excludeFromTabOrder: true }); // a complete snapshot
handle.focus();
handle.destroy();
```

A controlled toggle supplies `selected` and changes it only in response to the host's own state:

```js
const bold = document.querySelector('ui-toggle-button');
bold.options = { selected: editor.isBold() };
bold.addEventListener('ui-value-request', (event) => {
  if (!editor.canFormat()) {
    event.preventDefault();           // refused: the value stays as it was
    return;
  }
  editor.setBold(event.detail.value);
  bold.options = { selected: event.detail.value }; // accepted synchronously
});
```

### 2.4 Selectors, parts and identities

| Part | Selector | Cardinality | Identity | Notes |
| --- | --- | --- | --- | --- |
| Wrapper (element mode) | `ui-toggle-button` | one per instance | the element | Instance root while attached (`data-ui-root="toggle-button"`). |
| Toggle | `[data-ui-part="toggle"]` | exactly one per wrapper; must be a native `HTMLButtonElement` | the element reference, plus the `data-ui-key` value (see 3.5), both in `structure()` | In direct mode the root may be the native button, and the part attribute is then optional. |
| Nested boundaries | any `[data-ui-root]` or `ui-*` element | host-owned | n/a | Part queries use `owned()`, so a toggle inside a nested component is not counted for its ancestor. |

Missing and invalid structure follow the element base rules. The element stays `data-ui-ready="false"` until the structure is valid; the error is reported with `reportError`.

| Situation | Element | Direct attachment |
| --- | --- | --- |
| No toggle part yet | waits, probes on mutation, attaches when the part arrives | `Error` ("Expected one toggle part…") |
| Two or more toggle parts | reports the error, stays unready | `Error`, nothing attached |
| Toggle part is not a native `<button>` | reports the error, stays unready | `TypeError` |
| The native button is already controlled by another attachment | reports the error, stays unready | `Error` ("Toggle button is already attached") |
| Root not connected | attaches only when connected | `Error` from `lifetime` |

### 2.5 Options

```ts
export type ToggleButtonReason = 'press';

export interface ToggleButtonRequest {
  readonly value: boolean;            // the proposed selection (the opposite of the accepted value)
  readonly reason: 'press';
  readonly originalEvent?: MouseEvent; // the native click that activated the toggle
}
export interface ToggleButtonChange {
  readonly value: boolean;            // the accepted selection
  readonly reason: 'press';
}

export interface ToggleButtonOptions {
  /** Controlled selection when defined. `null` or a non-boolean is a TypeError. Default undefined (uncontrolled). */
  selected?: boolean;
  /** Uncontrolled initial value only. Default false. Changes after the attachment has started are ignored (see 4.1). */
  defaultSelected?: boolean;
  /** Write tabindex="-1" so Tab skips the toggle. Default false. */
  excludeFromTabOrder?: boolean;
  /** Prevent a pointer press from moving focus to the toggle. Default false. */
  preventFocusOnPress?: boolean;
  /** Focus the toggle once when the attachment is created. Default false. */
  autoFocus?: boolean;
  /** Cancelable. Return `false` to refuse an uncontrolled change; a throw is reported and does not refuse. Direct attachment only; the element dispatches `ui-value-request`. */
  onValueRequest?: (request: ToggleButtonRequest) => boolean | void;
  /** Uncontrolled accepted change only. Direct attachment only; the element dispatches `ui-value-change`. */
  onValueChange?: (change: ToggleButtonChange) => void;
  /** Press phases from the shared press service. Direct attachment only; the element dispatches `ui-press`. */
  onPressPhase?: (detail: PressDetail) => void;
}

export interface ToggleButtonHandle extends Controller<ToggleButtonOptions> {
  focus: (options?: FocusOptions) => void;
  /** The accepted selection. */
  readonly selected: boolean;
  /** The native toggle part of this attachment. */
  readonly control: HTMLButtonElement;
  /** The `data-ui-key` read at attachment, or null. */
  readonly key: string | null;
}

export function attachToggleButton(root: HTMLElement, options?: ToggleButtonOptions): ToggleButtonHandle;
```

`PressDetail` and `PointerKind` are re-exported from `internal/press`. The module has no top-level reference to `window`, `document` or `HTMLElement`, and it imports no element (conventions section 2). Unknown keys are ignored.

The element exposes `options` (the complete snapshot without the three callbacks), `selected` and `control` (read-only, `null` while not attached), `focus(options?)` and `refresh()`. Its scalar attributes are:

| Attribute | Option field | Type |
| --- | --- | --- |
| `default-selected` | `defaultSelected` | boolean (presence) |
| `exclude-from-tab-order` | `excludeFromTabOrder` | boolean (presence) |
| `prevent-focus-on-press` | `preventFocusOnPress` | boolean (presence) |
| `auto-focus` | `autoFocus` | boolean (presence) |

There is **no `selected` attribute**. A boolean attribute can only express presence, which cannot tell controlled `false` from "not controlled". Controlled selection is therefore a property (`options.selected`), as it is for the checkbox (`checked`).

Option precedence and update semantics are those of `UiElement`: an explicit `.options` field wins over its attribute, which wins over the default. A later attribute change updates its field. A later `.options` assignment is a new complete snapshot. Booleans use presence, so `default-selected="false"` still means the attribute is present (O-4 and section 4.1 explain the consequence).

Invalid values throw `TypeError` before any state changes, both in `attachToggleButton` and in `update()`. The checks are: a boolean field that is neither `undefined` nor a boolean; `selected: null`; a callback that is not a function. For `update()` the previous snapshot stays in force. For the element, an invalid `.options` assignment throws to the caller, and an invalid attribute is dropped (matrix 102).

### 2.6 Events

| Event | Dispatched on | Cancelable | Detail | When |
| --- | --- | --- | --- | --- |
| `ui-value-request` | the `ui-toggle-button` host (bubbles, composed) | yes | `ToggleButtonRequest` | once per eligible activation, whether or not the host later accepts it. Not raised while disabled, and not raised for a press that the press service suppresses. |
| `ui-value-change` | the host (bubbles, composed) | no | `ToggleButtonChange` | uncontrolled mode only, after a request was not refused. Never for `update()`, `refresh()`, an option change, or in controlled mode. |
| `ui-press` | the host (bubbles, composed) | no | `PressDetail` | the press phases from the shared service. Not while disabled. |

All three names already exist in `UI_EVENTS`. No new event name, state extension or state token is needed.

Rules:

1. **One request per activation.** An activation is one native `click` that the press service permits (section 5.2). The toggle does not raise a request on `keydown`, `keyup` or `pointerup`, so the several events of one Enter or Space activation cannot duplicate it.
2. **Order.** For an accepted uncontrolled activation a listener on the host or an ancestor sees `ui-value-request`, then `ui-value-change`, then the native `click` has already finished. A controlled host sees the request, and accepts it synchronously or later.
3. **Native events are untouched.** `click`, `keydown`, `keyup`, `focus`, `blur` and pointer events keep their names, order and counts. The toggle never re-dispatches them and calls `preventDefault()` only where the press service does (a repeated Enter `keydown`).
4. **Direct attachments dispatch no DOM `ui-*` events.** They call the callbacks.
5. `update()` never emits a request, a change or a press phase.

## 3. Value channels, controlled refusal and group ownership

### 3.1 The selection channel

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| `selected` (boolean) | option `selected` (property only, `true` or `false`; `null` is a TypeError) | `defaultSelected` option, else the `default-selected` attribute, else (O-4) the host's `aria-pressed` when it is `"true"` or `"false"`, else `false` | `ui-value-request` `{value, reason: 'press', originalEvent}`, cancelable. `value` is the opposite of the accepted selection. | controlled: the host supplies the next snapshot. A synchronous `update` inside the request handler is the acceptance (3.3). Uncontrolled: not refused, so the value is committed and `ui-value-change` is raised. | None. A form reset does not change a button, so the toggle keeps its value. | None. `type="button"` never submits, and no hidden input or `ElementInternals` value exists. Its `name` and `value` never produce a form entry. |

The API value is always a boolean (`selected`, `request.value`, `change.value`). The projection is `aria-pressed="true"` or `"false"`. The two never stand in for each other.

### 3.2 Selection and press are separate

`selected` is the committed value. `pressed` is the gesture in progress: a pointer inside the button while held, or a keyboard key held down. A press changes neither the committed value nor the request, so the request happens only on the activation. For example, a selected toggle that is being pressed shows `data-ui-state~="selected pressed"` until release, and only then does the request change the value.

### 3.3 Controlled acceptance

The control mode is fixed for an attachment (see 3.4 for the one-way adoption). In controlled mode the toggle never changes its own projection on a click. It waits for the host:

| Situation | `aria-pressed` after the event | Committed value | `ui-value-change` |
| --- | --- | --- | --- |
| controlled, not accepted | unchanged | unchanged | never |
| controlled, accepted synchronously inside the request handler (`options` set again) | the new value | the new value | never |
| controlled, accepted later (next `update`) | the new value at that update | the new value | never |
| controlled, `preventDefault()` | unchanged | unchanged | never |
| uncontrolled, not refused | the new value | the new value | once |
| uncontrolled, refused (`preventDefault()` or a callback returning `false`) | unchanged | unchanged | never |
| uncontrolled, the request handler throws | the new value (a throw is reported with `reportError` and does not refuse) | the new value | once |

A synchronous host acceptance works because of the queue. The controller raises the request inside the activation step. A reentrant `update` queues behind that step, and the controller then sends `REQUEST_RESULT` after the request has returned, so the queue processes the host's update first. When `REQUEST_RESULT` arrives the controller can see whether the host has already moved the value (the committed value is then the host's, and the result only clears the proposal). A second activation that arrives before `REQUEST_RESULT` is rejected, so one user action yields one request.

Because the native button has no checked state of its own, the controller never has to put the proposed value on the control and take it back. This is simpler than the checkbox, which uses the native input as its edit buffer.

### 3.4 Mode changes

| Update | Result |
| --- | --- |
| uncontrolled to uncontrolled (changing `defaultSelected`) | accepted, but `defaultSelected` is ignored after attachment (4.1). The committed value does not change. |
| uncontrolled to controlled (`selected` supplied) | Accepted under O-3: the committed value becomes `selected`, with no request and no change notice. If O-3 is rejected, this update throws `TypeError`. |
| controlled to controlled (new `selected`) | accepted. The committed value becomes the new `selected`. No notice. |
| controlled to uncontrolled (`selected` omitted) | throws `TypeError`, and the previous snapshot stays in force. The element reports it through `UPDATE_FAILED`. |

### 3.5 What a group needs from an item

The group owns selection; the item is an adapter. An item must expose exactly these things:

- **Identity.** A `data-ui-key` on the native toggle (O-2). It is part of `structure()`, so a change of key reattaches the controller. The group reads it, and a standalone toggle ignores it for the value. The `handle.key` readout returns it. The native `id` remains a DOM identity, host-owned and not written.
- **Controlled selection.** `selected` set by the group. A group-owned item is simply controlled. The group receives `ui-value-request` from the item (it bubbles), decides, and updates the items.
- **No commit of its own.** A controlled item never raises `ui-value-change`, so an item and its group cannot both commit the same selection.
- **Explicit re-registration.** A key change is a structural change. The controller is destroyed and recreated, and an uncontrolled value is preserved (4.2). A group that needs a new key removes the item and adds it again.

## 4. Lifecycle and preservation

### 4.1 Options replacement

`update()` replaces the complete snapshot. An omitted `excludeFromTabOrder` reverts to `false`, so its `tabindex` is restored. An omitted `defaultSelected` reverts to `false`, but that has no effect after attachment, because the committed value is not reset from the default. This matches the source: `useToggleState` reads `defaultSelected` only when the state is created. A changed `selected` is applied at once in controlled mode.

### 4.2 Reconnect, reattachment and preservation

An uncontrolled value is semantic state, so it survives a disconnect and a structural reattach (the native toggle replaced while connected), as the base class requires for declared values. The element's `preserve()` returns `{defaultSelected: handle.selected}` for an uncontrolled attachment and `{}` for a controlled one. The preserved value is applied after the explicit options, so on reconnect it wins over a `default-selected` attribute that the host changed while the element was detached. A controlled value is never preserved: the host is its authority.

### 4.3 Element lifecycle (shared base, referenced)

The element uses the shared `UiElement` lifecycle owner unchanged. The rows below show how this family uses each hook.

| Current state | Event | Guard | Next | Effect | Notes |
| --- | --- | --- | --- | --- | --- |
| detached | CONNECT | connected | waiting | observe subtree; probe | `observedAttributes` are the four scalar attributes. |
| waiting | PROBED | `partsComplete()` (exactly one toggle part) | attaching | `attachController(compose())` | Structure is `[button, data-ui-key]`. |
| waiting | PROBED | incomplete | waiting | none | Keeps observing. Data-ui-ready stays `false`. |
| attaching | ATTACHED | — | ready | `data-ui-ready="true"` | |
| attaching | FAILED | invalid structure or options | failed | `reportError` | Stays unready until the structure is fixed. |
| ready | OPTIONS / ATTRIBUTE | accepted | ready | `handle.update(compose())` | A refused update restores the accepted snapshot and throws to the caller. |
| ready | MUTATED | same structure | ready | `refresh()` | Rewrites the projection (4.4). |
| ready | MUTATED | structure changed | attaching | reattach with preserved value | The native toggle or `data-ui-key` changed. |
| any | DISCONNECT | — | detached | preserve, destroy handle, stop observing | Last accepted value is preserved (4.2). |
| detached | CONNECT | (reconnect) | waiting → attaching | attach with preserved value | |
| any | adoption into another document | — | detached, then waiting | old-document resources released first | `adoptedCallback` is a no-op; the disconnect and connect callbacks do the work. |
| any | direct `destroy()` | — | (handle destroyed) | release | Idempotent (4.5). |

### 4.4 Refresh

`refresh()` re-reads `:disabled` and rewrites `aria-pressed` and the `data-ui-state` tokens from the committed value. This is how a host write to `aria-pressed` is corrected: `aria-pressed` is a controller projection, not an input, and the controller does not observe it, so a host write is overwritten at the next reconciliation (matrix 109).

### 4.5 Destroy

`destroy()` is idempotent. It stops the press service, the owner and every lifetime resource, and restores the attributes the controller owns when they still hold the controller's last write (6.4). A handle that has been destroyed cannot affect a later attachment on the same root.

## 5. State machines

### 5.1 Owner `toggle-button`

One flat owner per attachment, built with `defineMachine` and `createOwner`. The press service is a separate, shared, flat owner (`internal/press`), and the element lifecycle is a third owner (section 4.3). They exchange events and never share state.

States: `attaching`, `ready`, `stopped`.

Context:

| Field | Meaning |
| --- | --- |
| `options` | the validated complete snapshot, with defaults applied |
| `controlled` | fixed at `INIT`; `options.selected !== undefined` |
| `accepted` | the committed boolean. Controlled: the last `selected`. Uncontrolled: the last committed value. |
| `disabled` | the latest native observation of `button.matches(':disabled')` |
| `pressed` | the latest `pressed` from a press `change` phase |
| `proposal` | `{id, value}` while a request is being dispatched, else `null` |
| `nextId` | monotonic proposal identity |

Events:

| Event | Sent by |
| --- | --- |
| `INIT` | the attachment, once, after the listeners exist and before the press service is attached |
| `OPTIONS {options}` | `handle.update` (after validation) |
| `NATIVE {disabled}` | the mutation observer on `disabled`, the press-start re-read, and `refresh` |
| `REFRESH` | `handle.refresh()` and the element's `refresh` |
| `PHASE {detail}` | the press service's `onPhase` |
| `ACTIVATE {event}` | the press service's `onActivate`, which the native `click` triggers when permitted |
| `REQUEST_RESULT {id, cancelled}` | the `dispatchRequest` effect, sent after its request callback or event has returned |
| `FOCUS {options}` | `handle.focus` |
| `DESTROY` | `handle.destroy`, or the owner's lifetime ending |

Effects, run in order after a commit:

| Effect | Work |
| --- | --- |
| `syncPress` | `press.update({disabled, pending: false, preventFocusOnPress, onPhase, onActivate})` |
| `project` | the commit projection (section 6), run from `commit` |
| `focusInitial` | `button.focus()` once, when `autoFocus` and not disabled |
| `focus` | `button.focus(options)` |
| `observe` | re-read `:disabled` and send `NATIVE` |
| `notifyPhase` | `onPressPhase` (direct) or the `ui-press` event (element) |
| `dispatchRequest` | call `onValueRequest` (direct) or dispatch `ui-value-request` (element); a throw is reported with `reportError`; then send `REQUEST_RESULT` |
| `notifyChange` | `onValueChange` or the `ui-value-change` event |
| `release` | `press.destroy()`, `life.destroy()`, `self.stop()` |

Transition table:

| State | Event | Guard | Next | Context change | Effects, in order | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| attaching | INIT | — | ready | `accepted` = `selected` if controlled, else resolved default (O-4); `disabled` and `pressed` read | syncPress, project, focusInitial | accepted |
| ready | OPTIONS | same mode, or uncontrolled to controlled (O-3) | ready | `options` replaced; `accepted` = `selected` when controlled | syncPress, project | accepted |
| ready | OPTIONS | controlled to uncontrolled | ready | none | none | rejected `mode` (the direct API throws `TypeError` before queuing) |
| ready | NATIVE | `disabled` changed | ready | `disabled` | syncPress, project | accepted |
| ready | NATIVE | `disabled` unchanged | ready | none | none | ignored `unchanged` |
| ready | REFRESH | — | ready | none | observe, project | accepted |
| ready | PHASE | phase is `change` | ready | `pressed` = `detail.pressed` | notifyPhase, project | accepted |
| ready | PHASE | any other phase | ready | none | notifyPhase | accepted |
| ready | ACTIVATE | not disabled and `proposal` is `null` | ready | `proposal` = `{id: nextId, value: !accepted}`; `nextId` + 1 | dispatchRequest | accepted |
| ready | ACTIVATE | disabled | ready | none | none | rejected `disabled` |
| ready | ACTIVATE | a `proposal` is outstanding | ready | none | none | rejected `request in progress` |
| ready | REQUEST_RESULT | `proposal.id === id`, not cancelled, uncontrolled | ready | `accepted` = `proposal.value`; `proposal` = `null` | project, notifyChange | accepted |
| ready | REQUEST_RESULT | `proposal.id === id`, cancelled or controlled | ready | `proposal` = `null` | none | accepted (clears the proposal only) |
| ready | REQUEST_RESULT | `proposal` is `null` or another id | ready | none | none | ignored `stale` |
| ready | FOCUS | not disabled | ready | none | focus | accepted |
| ready | FOCUS | disabled | ready | none | none | ignored `disabled` |
| attaching, ready | DESTROY | — | stopped | `proposal` = `null` | release | accepted |
| stopped | any | — | stopped | none | none | ignored `stopped`; a late callback is counted by the ledger |

A removal during a request ends the owner before `REQUEST_RESULT` is processed, so the queued result is dropped and nothing is committed or notified for the removed attachment (matrix 006).

### 5.2 Activation and the press service

The press service (`internal/press`) owns the press machine: `idle`, `pointer-inside`, `pointer-outside`, `keyboard`. For this family its behaviour is:

- A pointer press starts when the pointer goes down over the toggle and the toggle is not disabled. It reports `start` and `change` (`pressed: true`). Leaving reports `change` (`pressed: false`); re-entering reports `change` (`pressed: true`).
- A release over the toggle reports `up` and `end`. Activation happens on the native `click`, which browsers fire only for the primary button and only when the press ends over the same element. A release elsewhere produces no click, so no request.
- Enter fires its `click` on `keydown` (the native behaviour), so the value changes before `keyup`. This is recorded as D-006. Space fires its click on `keyup`. The press service suppresses repeated Enter activations, so auto-repeat does not toggle again.
- A click while disabled is suppressed. A disabled button does not dispatch `click`, so no request is raised.

### 5.3 Native observation and the disabled state

Native `disabled` is the authority, and the controller only observes it. Three inputs report it: a mutation observer on the `disabled` attribute, a re-read at every pointer press start (a disabled `fieldset` ancestor raises no event of its own), and `refresh()`. The press-start listener is registered before the press service's own, so it runs first. Ancestor `fieldset` changes are noticed only at those three points (P-9, matching the button's O-8).

### 5.4 Resources

Every listener, observer and press handle is acquired through the attachment's `lifetime`, so the shared ledger counts it. The expected resource footprint is: one attachment, two machine owners (the toggle owner and the press owner; the element owner is not counted), its listeners, one mutation observer, and no timers, frames, subscriptions, services or captures. The press service holds a pointer capture only where it already documents one. `expectReleased` must find every counter at its detached baseline after each case.

## 6. Public projections

| Subject | Projection | Meaning | Source of truth | Native or semantic counterpart |
| --- | --- | --- | --- | --- |
| Toggle | `aria-pressed="true"` or `"false"` | The committed selection. Always written, as the source does. | accepted value | itself (ARIA) |
| Toggle | `data-ui-state` token `selected` | Same meaning as `aria-pressed="true"`. Written only when true. | accepted value | `aria-pressed` |
| Toggle | `data-ui-state` token `pressed` | A press gesture is in progress (pointer inside, or keyboard key held). Written only while true. | press `change` phases | none |
| Toggle | `data-ui-state` token `disabled` | Native `disabled` is observed. | native `:disabled` | native `disabled` |
| Root (wrapper or native button) | `data-ui-root="toggle-button"` | Instance boundary while attached. | lifetime | none |
| Wrapper | `data-ui-ready` `"true"` or `"false"` | Readiness. | element lifecycle | none |

Not projected, and why:

- `data-ui-activity` and `data-ui-result`: a toggle has no operation (O-11).
- `readonly`, `invalid`, `required`, `empty`, `checked`, `mixed`, `open`, `expanded`, `current`, `dirty`, `touched`, `highlighted`: none is a fact about a toggle.
- `hovered` and `focused`: the common vocabulary has no such tokens. Hover is `:hover`; focus is `:focus` and `:focus-visible`.

Compatibility aliases: the source's `data-selected`, `data-pressed`, `data-disabled`, `data-hovered`, `data-focused` and `data-focus-visible` are not reproduced (P-4). Nothing in this repository styles the new tag. `theme.css` lists `toggle-button` among the families that will consume `--ui-toggle-button-*` hooks, but no stylesheet exists yet, so no alias is required now.

## 7. DOM ownership and semantics

| Element or part | Host-owned | Controller-owned | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Wrapper `ui-toggle-button` (element mode) | attributes, children, the option attributes | `data-ui-root`, `data-ui-ready` | none | `data-ui-root` by lifetime, conditionally. `data-ui-ready` is element state. |
| Native toggle `[data-ui-part="toggle"]` (or the root in direct mode) | text content and content inside it, `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-controls`, `aria-expanded`, `aria-haspopup`, `aria-disabled`, `disabled`, `name`, `value`, `form`, `formaction` and the other `form*` attributes, `data-ui-key`, `class`, `style`, `hidden`, `title` | `aria-pressed`, `data-ui-state` tokens (merged with any token another attachment writes), `tabindex` while `excludeFromTabOrder` is true, `type` only when absent, `data-ui-root` in direct mode | the native button for activation, focus, `disabled`, and the keyboard | `aria-pressed` and `tabindex` restored to their pre-attachment value only if the current value still equals the last write. `type` removed only if the controller added it and it is unchanged. Tokens restored through `projectTokens`. |

Roles and names: the toggle is a `button` with `aria-pressed`. Its name comes from its content or from host labelling, and the controller adds none. The controller never adds `aria-label`, a description or a live region. A toggle has no status part (the button's pending announcement does not apply).

Keyboard: the toggle is reached by native Tab order (no roving focus, no arrow keys). Enter and Space activate it, as in section 5.2. `excludeFromTabOrder` writes `tabindex="-1"` and leaves pointer and `focus()` working.

Pointer: mouse, pen and touch activate through the native `click`. A press that starts on one toggle and ends on another does nothing. Non-primary buttons press and release without activating, because the browser fires no `click` for them, so the controller needs no special case beyond the primary-release filter the button family already uses.

Functional style: the controller writes no style property. The style ownership table is empty (`styleOwnership: []`).

Appearance: the controller never writes colour, font, border or decorative state. Hosts style the toggle through their own selectors and the `data-ui-state` and `aria-pressed` projections.

## 8. Source surface and disposition

Every member of the slice is recorded below. Disposition uses the template vocabulary: **implement**, **native equivalent**, **integration deferred** (React only), **appearance deferred**, **compatibility difference** (P-n), **not exposed by source**, **not applicable**. A row marked P-n is a proposal until the orchestrator accepts it.

### 8.1 Behavioural members

| Source member | Keel surface | Type and allowed values | Default | Initial, update and reset | Owner and reflection | Requirement IDs | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `isSelected` | option `selected`; property only | boolean, or `undefined` (uncontrolled) | undefined | Initial: the controlled value. Update: replaces the controlled value. No reset. Switching from controlled to uncontrolled throws. | host (input); controller projects `aria-pressed`, `selected` | 003, 009, 101 | implement |
| `defaultSelected` | option `defaultSelected`; attribute `default-selected` | boolean | `false` (or O-4 host `aria-pressed`) | Initial only. Later changes are ignored (4.1). | host input; preserved on reconnect (4.2) | 003, 004, 007, 110 | implement |
| `onChange(isSelected)` | `ui-value-request` (cancelable) and `ui-value-change` (after acceptance); callbacks `onValueRequest`, `onValueChange` | `ToggleButtonRequest`, `ToggleButtonChange` | n/a | Raised per activation (request) or per accepted uncontrolled change (change). Never from `update`. | controller emits; host consumes | 001, 003, 005 | implement. Request before commit: P-2. |
| `onPress`, `onClick` (alias) | the request (3.1) and `ui-press` phases; no separate `ui-action` (O-5) | n/a | n/a | After the request, once per activation | controller | 001, 104 | implement. P-1 for timing. |
| `onPressStart`, `onPressEnd`, `onPressUp`, `onPressChange` | `ui-press` with `phase` `start`, `end`, `up` or `change` (`pressed` for `change`) | `PressDetail` from `internal/press` | n/a | As the press service reports | press service | 002, 104 | implement |
| `PressEvent.pointerType`, `shiftKey`, `ctrlKey`, `metaKey`, `altKey` | `PressDetail` fields on `ui-press`; the request's `originalEvent` carries the modifiers | as source | n/a | n/a | press service, native click | 001, 111 | implement |
| `PressEvent.x`, `y`, `key` | `PressDetail` fields, pointer and keyboard phases (A-2 in the button freeze) | number, string | n/a | n/a | press service | 104 | implement |
| `PressEvent.continuePropagation()` | not provided; events bubble normally | n/a | n/a | n/a | native | 104 | compatibility difference (P-7) |
| `PressEvent.target` | `event.target` of the dispatched event, or `originalEvent.target` | n/a | n/a | n/a | native | 104 | native equivalent |
| `isPressed` (render prop) | token `pressed` on the native toggle | token | absent | follows the `change` phases | read-only projection | 002, 101 | implement |
| `isSelected` (render prop) | token `selected` and `aria-pressed` | token | absent | follows the accepted value | read-only projection | 002, 101 | implement |
| `isDisabled` (render prop); `isDisabled` option | native `disabled` (observed, never written); token `disabled` | boolean attribute | absent | observed (5.3) | native | 004, 101 | native equivalent. O-7 |
| `isHovered`, `HoverEvent`, `HoverEvents`, `onHoverStart`, `onHoverEnd`, `onHoverChange` | `:hover` and host pointer events | pseudo-class, DOM events | n/a | not wrapped | native | 101 | compatibility difference (P-3, P-6) |
| `isFocused`, `isFocusVisible`, `onFocus`, `onBlur`, `onFocusChange` | `:focus`, `:focus-visible`, native `focus`, `blur`, `focusin`, `focusout` | pseudo-class, DOM events | n/a | not wrapped | native | 101, 105 | native equivalent (P-3) |
| `onKeyDown`, `onKeyUp` | native `keydown`, `keyup` | DOM events | n/a | not wrapped | native | 001 | native equivalent |
| `autoFocus` | option `autoFocus`; attribute `auto-focus` | boolean | `false` | Applied once, at creation, not when disabled. Never on `update`, reconnect or reattach. | controller calls `focus()` once | 106 | implement |
| `excludeFromTabOrder` | option `excludeFromTabOrder`; attribute `exclude-from-tab-order` | boolean | `false` | While true, `tabindex="-1"` is written. Turning it off restores the host value. | controller writes `tabindex` | 107, 008 | implement |
| `preventFocusOnPress` | option `preventFocusOnPress`; attribute `prevent-focus-on-press` | boolean | `false` | Passed to the press service, which cancels the default of `mousedown` | press service | 108 | implement |
| `focus` (no source member) | `focus(options?)` on the handle and element (O-8) | `FocusOptions` | n/a | focuses the native toggle if attached and not disabled, otherwise a no-op | native | 105 | implement (Keel addition, O-8) |
| `id` (ToggleButtonProps) | native `id` (DOM identity, host-owned) and `data-ui-key` (group key, O-2) | string | none | `data-ui-key` is part of `structure()`; a change reattaches | host input; controller reads | 113 | implement, with O-2 reconciliation |
| `aria-pressed` (passed through) | the controller always writes it from the committed value | `"true"`, `"false"` | `"false"` | The host's value is overwritten (4.4) | controller | 101, 109 | parity: the source's `mergeProps` also overrides a host `aria-pressed` |
| `aria-disabled` | host ARIA, passed through; does not block activation | boolean string | absent | host-owned | host | 004 | native equivalent (P-9 note: ARIA only, as the button) |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-controls`, `aria-expanded`, `aria-haspopup` | host attributes, passed through | strings | absent | host-owned; never written by the controller | host | 112 | native equivalent |
| `slot` (SlotProps) | not applicable | n/a | n/a | n/a | n/a | n/a | integration deferred |
| `children` (content and render function) | host markup inside the native toggle; the render function is integration deferred | content | n/a | host-owned | host | 008 | native equivalent (content); integration deferred (function) |
| `render` (DOMRenderFunction) | not applicable | n/a | n/a | n/a | n/a | n/a | integration deferred |
| `className`, `style` (ClassNameOrFunction, StyleOrFunction) | host `class` and `style`; the controller writes neither | strings | absent | host-owned | host | n/a | appearance deferred |
| `ToggleButtonRenderProps` | tokens and pseudo-classes (8.1 rows above) | n/a | n/a | n/a | n/a | n/a | integration deferred (a render-prop type has no DOM form) |
| `ToggleButtonContext` | not applicable | n/a | n/a | n/a | n/a | n/a | integration deferred |
| `state: ToggleState` (render prop) | the `selected` attribute projection and the `selected` readout on the handle | boolean | n/a | n/a | n/a | 101 | integration deferred (the setter and `toggle()` are not exposed by the source's toggle either) |

### 8.2 Inherited DOM and global members (enumerated native groups)

| Group | Members | Disposition |
| --- | --- | --- |
| Global attributes | `dir`, `lang`, `hidden`, `inert`, `translate`, `suppressHydrationWarning` (React only) | native equivalent; `suppressHydrationWarning` integration deferred |
| Mouse and pointer event props | `onMouseDown`, `onMouseUp`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseOver`, `onMouseOut`, `onContextMenu`, `onAuxClick`, `onDoubleClick`, `onPointerDown`, `onPointerUp`, `onPointerMove`, `onPointerCancel`, `onPointerEnter`, `onPointerLeave`, `onPointerOver`, `onPointerOut`, `onGotPointerCapture`, `onLostPointerCapture` and their `Capture` variants where declared | native equivalent: native listeners (capture where needed) | native equivalent |
| Touch event props | `onTouchStart`, `onTouchMove`, `onTouchEnd`, `onTouchCancel` and their `Capture` variants | native equivalent | native equivalent |
| Transition, animation, scroll, wheel and drag props | `onAnimation*`, `onTransition*`, `onScroll`, `onWheel`, `onDrag`, `onDragStart`, `onDragEnd`, `draggable` | native equivalent | native equivalent |
| Form-related button attributes | `type` (see P-11 and O-6), `form`, `formAction`, `formEncType`, `formMethod`, `formNoValidate`, `formTarget`, `name`, `value` | not exposed by source; Keel keeps the native attributes host-owned and inert for a `type="button"` toggle | not exposed by source |
| Link attributes | `href`, `target`, `rel`, `elementType` | not exposed by the source's toggle (it renders a `button` only) | not applicable |
| `aria-current` | not exposed by the source's toggle | not applicable | not applicable |
| `readOnly`, `isReadOnly` (through `ToggleStateOptions`) | not exposed by the source's toggle | not applicable (parity) | not applicable |
| `isRequired`, `isInvalid`, `Validation`, `ValidationResult` | not exposed by the source's toggle | not applicable | not applicable |
| `isPending` | not inherited (the source's `ToggleButtonRenderProps` omits it) | not applicable (the toggle has no pending state; see O-1 for why it does not reuse the button's pending) | not applicable |

### 8.3 Types pulled in by the source's type closure

`ButtonProps` and `ButtonRenderProps` (`react-aria-components`), `AriaButtonProps`, `AriaBaseButtonProps`, `LinkButtonProps`, `FocusableProps`, `FocusableOptions`, `FocusableElement`, `KeyboardEvent`, `Key`, `PressEvent`, `PressEvents`, `HoverEvent`, `HoverEvents`, `SlotProps`, `RenderProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `DOMRenderFunction`, `DOMRenderProps`, `ContextValue`, `ToggleState`, `ToggleGroupState`, `ToggleGroupProps` and the other records for `ComboBox`, `NumberField`, `MenuTrigger`, `Filter`, `useFilter`, `Node`, `SelectionMode`, `OverlayTriggerProps`, `ValueType`, `ValidationState`, `ChangeValueType`. These are owned by other families, or describe the React runtime, and are not applicable to this family unless named above.

## 9. Style ownership

None. The controller writes no inline style. `styleOwnership: []` in the spec. Geometry is not needed: a toggle has no popup, no virtual surface and no measured position.

## 10. Acceptance matrix

Every case runs in `chromium`, `firefox` and `webkit` unless a row says otherwise. Titles begin with the requirement ID. Mouse presses use `pointerPress` or `pointerPressAt` from `tests/browser/support/input.js` (D-047). Engine differences are recorded in the case with a comment and keep an assertion for every engine (D-017, D-043). Simulated events are labelled as such.

Requirement IDs 101 onward are new, resolved from the brief and the source.

### TOGGLE-BUTTON-001 Activation toggles the value and makes exactly one request

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 001 mouse click on an unselected toggle requests true once and commits it | uncontrolled, `defaultSelected` false; one real press and release on the toggle | `aria-pressed="true"`; one `ui-value-request` `{value: true, reason: 'press'}`; one `ui-value-change` `{value: true}` |
| 001 mouse click on a selected toggle requests false once and commits it | uncontrolled, `defaultSelected` true | `aria-pressed="false"`; one request with `value: false`; one change |
| 001 Space activates on release, once | Tab to the toggle; press and release Space | value toggles on `keyup`; one request |
| 001 Enter activates on keydown, once (D-006) | Tab to the toggle; press Enter | value toggles before `keyup`; one request |
| 001 held Enter auto-repeat does not toggle again | keydown Enter with `repeat: true` several times | one request and one change in total |
| 001 release outside the toggle sends no request | real press on the toggle, pointer moved off, released | no request, no change, value unchanged |
| 001 non-primary button press sends no request | trusted right-button press and release over the toggle | no request, no change |
| 001 two successive clicks give two requests in order | two real clicks | two requests and two changes; value back to its start |
| 001 request precedes change, each once, seen from an ancestor | host listener on the fixture root | event order is request then change; each name seen once per activation |

### TOGGLE-BUTTON-002 Selection and press are independent

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 002 a selected toggle with no press shows selected, not pressed | `defaultSelected` true; wait with no input | `aria-pressed="true"`; token `selected` present; `pressed` absent; no request |
| 002 pressing a selected toggle shows pressed while selected stays until release | pointer down on the selected toggle, held | tokens `selected pressed`; value still true |
| 002 leaving during a press clears pressed; returning restores it | pointer down, move out, move back, release inside | `pressed` toggles with the pointer; one request on release inside |
| 002 a held Space shows pressed and keeps the value until keyup | keyboard Space down, then up | `pressed` while down; value changes on keyup |
| 002 press phases arrive once each, in order | pointer press and release | `ui-press` order: `start`, `change` (true), `up`, `end`, `change` (false); each once |

### TOGGLE-BUTTON-003 Controlled and uncontrolled value channels

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 003-a controlled click without acceptance leaves the value | `selected` false; click; host ignores the request | request `{value: true}` once; `aria-pressed="false"`; no change event |
| 003-b controlled, accepted synchronously in the request handler | host sets `options.selected` to `event.detail.value` inside the handler | `aria-pressed="true"`; token `selected`; one request; no change event |
| 003-c controlled, accepted later | click; host updates `selected` after a timeout or a second action | value unchanged until the update; then `aria-pressed` follows; no request from the update |
| 003-d controlled `preventDefault()` leaves the value | `selected` false; the request is cancelled | unchanged; no change event |
| 003-e host changes the value inside the request handler to something else | host sets `selected` to `false` inside the handler when the request is for `true` | final value false; one request |
| 003-f uncontrolled `preventDefault()` refuses | `defaultSelected` false; cancel the request | unchanged; no change event |
| 003-g uncontrolled direct callback returning `false` refuses | direct attachment; `onValueRequest` returns `false` | unchanged; no change callback |
| 003-h a throwing request handler is reported and does not refuse | direct attachment; `onValueRequest` throws | `reportError` called; value commits; one change |
| 003-i an accepted uncontrolled change emits one change with the new value | uncontrolled, not refused | one `ui-value-change` `{value, reason: 'press'}` |
| 003-j `selected: null` or a non-boolean throws `TypeError` | direct `attachToggleButton` and `update`; element `.options` | `TypeError`; previous state kept |
| 003-k controlled to uncontrolled update throws and keeps the previous snapshot | controlled attachment; `update` without `selected` | `TypeError`; the element reports it through `UPDATE_FAILED` |
| 003-l uncontrolled to controlled adoption by update (O-3) | uncontrolled; `update({selected: true})` | committed value true; no request; no change; `aria-pressed="true"` |
| 003-m an options update never emits a request or a change | both modes; several updates | no `ui-value-request`, no `ui-value-change`, no `ui-press` |
| 003-n changing `defaultSelected` after attachment does not change the committed value | uncontrolled, `defaultSelected` false; update to true | `aria-pressed="false"` still |
| 003-o `defaultSelected` is ignored in controlled mode | `selected` false and `defaultSelected` true | `aria-pressed="false"` |

### TOGGLE-BUTTON-004 Disabled blocks activation and press

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 004 disabling during a pointer press: the release does nothing | pointer down; set `disabled` in the page; release over the toggle | no request, no change, `pressed` absent |
| 004 disabling during a Space press: keyup does nothing | Space down; set `disabled`; Space up | no request, no change |
| 004 a disabled toggle shows `disabled`, no pressed, and ignores clicks | `disabled` attribute at attachment; click | token `disabled`; no request; `pressed` absent |
| 004 re-enabling restores activation with no stale press | disabled, then enabled, then click | one request |
| 004 a disabled `fieldset` ancestor blocks activation, observed at press start (P-9) | toggle inside a disabled `fieldset`; click | no request |
| 004 host `aria-disabled="true"` alone does not block (ARIA only) | `aria-disabled="true"`, not `disabled`; click | one request (documented: use native `disabled`) |

### TOGGLE-BUTTON-005 A group owns selection; an item does not commit independently

Uses the host-owned test group described in O-10.

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 005 one activation of a grouped item sends one request to the group and no item change | items with `data-ui-key`, each controlled; the group listens on the fixture root | one request reaches the group; no `ui-value-change` from any item |
| 005 the group accepts by updating the items | group sets `selected` on the item from its decision | the item's `aria-pressed` follows the group, and no item change is emitted |
| 005 a group refusal leaves every item unchanged | group calls `preventDefault()` | no item value changes |
| 005 an item's request does not change another item | two items, click one | only the clicked item's request; the other item's value unchanged |

### TOGGLE-BUTTON-006 Removal during activation cannot affect a replacement with the same key

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 006 removing the item inside its request handler commits nothing | remove the element from the request handler | no change; no error; the removed handle is destroyed |
| 006 the old handle cannot change a replacement with the same key | remove; mount a new item with the same `data-ui-key`; call `update` on the old handle | the replacement's value does not change |
| 006 removing the item while the pointer is down: the release does nothing | pointer down; remove the item; release at the same point | no request; no change |
| 006 destroying the old handle after replacement leaves the replacement's attributes alone | destroy the old handle after the new item attaches | the new item keeps its `aria-pressed` and `data-ui-root` |

### TOGGLE-BUTTON-007 Markup, initialisation and upgrade

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 007 plain markup initialised by `innerHTML` becomes ready with a correct name and state | `<ui-toggle-button><button type="button" data-ui-part="toggle" aria-pressed="true">Bold</button></ui-toggle-button>` | `data-ui-ready="true"`; `aria-pressed="true"`; accessible name `Bold` |
| 007 `aria-label` and `aria-labelledby` pass through unchanged | a host `aria-labelledby` pointing at an external label | the host attributes are unchanged after attachment and destroy |
| 007 properties assigned before upgrade are recovered (probe tag) | reserved tag subclass of the exported class; `options` set before registration | the recovered `selected` value is committed |
| 007 a missing toggle part keeps the element unready until it arrives | element with no toggle part, then the part appended | `data-ui-ready="false"`, then `"true"` |
| 007 two toggle parts report an error and stay unready | two parts | `reportError` consumed by `suite.consumeBrowserErrors`; `data-ui-ready="false"` |
| 007 a toggle part that is not a native button reports an error | `<div data-ui-part="toggle">` | error reported; unready |
| 007 `type` is written only when absent, and removed on destroy | no `type`; attach; destroy | `type="button"` while attached; absent after destroy |
| 007 an explicit `type="submit"` is never rewritten (P-11) | `type="submit"`, inside a form, with a submitter; click | the attribute stays `submit`; the form submits natively |

### TOGGLE-BUTTON-008 Options replacement, refresh and child changes

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 008 a complete snapshot replaces the old one | `excludeFromTabOrder` true, then `update({})` | `tabindex` restored (absent); the omitted option has its default |
| 008 an omitted `preventFocusOnPress` reverts to its default | set true, then update without it | activation and focus behave as the default |
| 008 changing the host label text keeps the value and the request count | change the text content; click | value still the committed one; one request |
| 008 replacing the native toggle reattaches and keeps the uncontrolled value | remove and insert a new `<button data-ui-part="toggle">` while connected | the new button shows the preserved value; `pressed` token absent |
| 008 `refresh()` rewrites `aria-pressed` from the committed value (4.4) | host sets `aria-pressed` to the wrong value; `refresh()` | `aria-pressed` restored; `selected` token unchanged |
| 008 a toggle nested in another component's wrapper is not an owned part | a `ui-toggle-button` inside another element's wrapper but outside the outer native button | the outer attachment's owned part is unchanged |
| 008 content inside the toggle (icon element) activates once | a `<span>` child; click on the span | one request |

### TOGGLE-BUTTON-009 Controlled channel agrees across refusal, acceptance and replacement

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 009 refused, accepted, and externally replaced: committed value, `aria-pressed` and tokens agree at each step | controlled; refuse; accept; the host replaces the value | at each step `aria-pressed`, `selected` and `selected` readout match |
| 009 the toggle contributes no form entry | toggle with `name` and `value` inside a form; `new FormData(form)` | no entry for the toggle, whatever its value |
| 009 an external replacement after refusal shows the host value | refuse; host sets `selected` true later | `aria-pressed="true"`; no change event |

### TOGGLE-BUTTON-010 Disconnect and reconnect during interaction

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 010 pointer held, element removed, released over the same point | pointer down; remove the element; release at the point | no request, no change; `expectReleased` clean |
| 010 Space held, element removed, keyup | Space down; remove; keyup | no request, no change |
| 010 reconnecting the same element keeps the uncontrolled value | accept a change; remove and re-insert the element | the value is preserved; no request from the reconnect |
| 010 reconnecting a controlled element uses the host's value | controlled; host value is `true`; remove and re-insert | `aria-pressed="true"` from the host, not a preserved value |
| 010 replacing the fixture with a new toggle of the same ID leaves the old press alone | pointer down on the old toggle; replace fixture; release on the new toggle at the same point | no request on the new toggle |

### TOGGLE-BUTTON-011 Independence, nesting and restoration on destroy

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 011 two instances keep their own values and keys | two toggles, different keys; click one | the other is unchanged; keys read correctly |
| 011 Tab moves between two toggles natively | Tab, Tab | focus order follows the DOM; no roving tabindex |
| 011 a nested element's parts are not the outer element's parts | outer element containing a nested `ui-toggle-button` outside its native toggle | the outer element binds only its own toggle |
| 011 destroy removes the owned attributes and restores host attributes | attach; destroy | `data-ui-root` removed; `aria-pressed` restored to the host's value; tokens removed |
| 011 a host change to `aria-pressed` survives destroy | host writes `aria-pressed` after attachment, then destroy | the host's value is kept, because it no longer equals the controller's last write |
| 011 a host `tabindex` survives destroy when the toggle is not excluded | host `tabindex="0"`; attach; destroy | `tabindex` is `0` |

### TOGGLE-BUTTON-012 Repeatability and leak regressions

| Case | Setup and input | Expected result |
| --- | --- | --- |
| 012 the sequence of 001-a, 002-a and 003-b runs twice on one page | run the same three cases, then again | the same results both times; `expectReleased` clean after each |
| 012 destroy, recreate and press in a different order | create, destroy, create, press, destroy | one request per press; no leftover listener or observer |

### New requirements

| Requirement ID | Source or rationale | Cases |
| --- | --- | --- |
| 101 projection: tokens and attributes | K29; section 6 | `aria-pressed` is always `"true"` or `"false"`; `selected`, `pressed` and `disabled` tokens appear only when true; no `hovered`, `focused`, activity, result or readonly token; `data-ui-ready` on the wrapper only |
| 102 invalid options | section 2.5 | non-boolean `defaultSelected`, `excludeFromTabOrder`, `preventFocusOnPress` and `autoFocus` throw `TypeError`; a non-function callback throws; unknown keys are ignored |
| 103 readonly, invalid, required and pending are not exposed | sections 2.5 and 8 | the controller writes no `aria-readonly`, `aria-invalid`, `aria-required`, `aria-busy` or `data-ui-activity` (one case per attribute, in one test) |
| 104 press details carry position and key | A-2 of the button freeze | pointer phases carry `x` and `y`; keyboard phases carry `key`; no phase while disabled |
| 105 `focus()` focuses the native toggle | O-8 | focus moves to the button; a no-op when disabled or detached |
| 106 `autoFocus` applies once, at creation | section 8 | focused after creation; not refocused by `update`, reconnect or reattach; not applied when disabled |
| 107 `excludeFromTabOrder` writes `tabindex="-1"` and restores the host value | section 7 | Tab skips it; pointer and `focus()` still work; turning it off restores the host value |
| 108 `preventFocusOnPress` keeps focus where it was | section 8 | pointer press does not move focus (assert per engine with a comment, D-017); activation still toggles; keyboard focus unaffected |
| 109 a host write to `aria-pressed` is not an input | section 4.4 | a host write is not a request and does not change the committed value; `refresh()` restores it |
| 110 initial value precedence (O-4) | section 2.5 and O-4 | `selected` beats `defaultSelected`; `defaultSelected` beats `default-selected` absent; host `aria-pressed="true"` beats the default only when no other value is given |
| 111 modifier-key clicks still toggle | section 5.2 | Shift-click and Alt-click toggle once; the modifiers are present on `originalEvent` and on the `ui-press` detail |
| 112 host ARIA passes through unchanged | section 7 | `aria-controls`, `aria-expanded`, `aria-haspopup`, `aria-describedby` and `aria-details` are untouched by attach, refresh and destroy |
| 113 the `data-ui-key` identity | O-2 and section 3.5 | the handle's `key` reads the attribute; a change reattaches and keeps the uncontrolled value; absence gives `null` |
| 114 touch tap toggles once | touch emulation (`contextOptions` `hasTouch: true`) | one tap, one request. Chromium and WebKit run it. Firefox: if the engine does not emulate touch in Playwright, record the gap; do not skip silently. |
| 115 destroy is idempotent and the handle becomes inert | section 4.5 | a second `destroy` does nothing; `update` and `focus` after destroy are ignored; the element can reattach |

### Counts

Cases in this matrix: 001 (9), 002 (5), 003 (15), 004 (6), 005 (4), 006 (4), 007 (8), 008 (7), 009 (3), 010 (5), 011 (6), 012 (2), and the new requirements 101 to 115 (one test or row each, 15 rows). That is 74 requirement-row cases plus the 15 new requirement rows, 89 in total. Section 11 lists the rows that are not applicable or carry an engine gap.

## 11. Not applicable, engine gaps and evidence boundary

- **Read-only, invalid, required and pending** do not apply. Case 103 proves the controller writes none of their attributes.
- **Form submission** does not apply to the value: a toggle has no submitted value. Case 009 proves the absence of a form entry.
- **Touch (114)**: touch emulation is Playwright's, not a physical device. Firefox may not emulate touch; that would be an explicit engine gap.
- **WebKit mouse focus**: WebKit does not focus a button on a mouse click unless it has a `tabindex` (D-017, refined by D-043). Cases that assert focus after a mouse press assert it per engine with a comment, and keep an assertion for every engine.
- **Screen readers and other assistive technology**: no claim is made. The cases prove DOM and ARIA exposure only.
- **Evidence for group ownership** (005, 006) is the host-owned test group in O-10, not the real group family.

## 12. Assignment boundary

- Allowed paths (from the assignment): `packages/design-system/src/behaviours/toggle-button/`, `packages/design-system/src/elements/toggle-button.ts`, `packages/design-system/tests/browser/toggle-button.spec.js`, `packages/design-system/docs/components/toggle-button.md`, `packages/design-system/docs/implementation/contracts/toggle-button.md`, `packages/design-system/docs/implementation/reports/toggle-button.json`.
- Shared paths the worker must not edit: `package.json`, `package-lock.json`, `packages/design-system/package.json`, `packages/design-system/src/internal/`, `packages/design-system/src/elements/base.ts`, `packages/design-system/tests/browser/support/`, `packages/design-system/vite.browser.config.ts`, `packages/design-system/playwright.config.js`, `packages/design-system/biome.json`, `packages/design-system/src/index.ts`, and the rest of `packages/design-system/docs/implementation/`. O-1 proposes one shared addition (`src/internal/native-button.ts`) that the orchestrator would own.
- One browser test file: `tests/browser/toggle-button.spec.js`, using `componentFile` with `entry: '/build/elements/toggle-button.js'`, `tags: ['ui-toggle-button']`, `controlledClock: false` (the toggle has no timers), `styleOwnership: []`, `verifyReleased: expectReleased`, and `contextOptions: { hasTouch: true }`. Direct-attachment cases import `/build/behaviours/toggle-button.js` into the page.
- Commands (from the worktree, after the `node_modules` symlink, from `packages/design-system`): `npm run build:browser`; `KEEL_TEST_PORT=43248 KEEL_TEST_OUTPUT=test-results/toggle-button npx playwright test -c playwright.config.js tests/browser/toggle-button.spec.js --workers=1 --project=chromium`; the same without `--project`; `npx tsc -p tsconfig.json --noEmit`; and `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/toggle-button src/elements/toggle-button.ts tests/browser/toggle-button.spec.js`.
- Browser projects: `chromium`, `firefox`, `webkit`, run in sequence with one worker (D-048).
- Documentation output: `docs/components/toggle-button.md` (the public contract in prose), and the worker report `docs/implementation/reports/toggle-button.json`.
- Blocked dependencies: none that prevent drafting. Contract issues O-1 to O-3 and O-7 need an answer before implementation starts, because they decide which shared code is used and which API surface exists.

## 13. Differences and approval

Nothing below is approved. The authority for each row is "pending orchestrator".

### 13.1 Source facts relied on

These were read in the pinned Adobe files `useToggleButton.ts`, `useToggleState.ts`, `ToggleButton.tsx` and `useButton.ts`, and in the slice. The source toggles the state from `usePress`'s `onPress` (chained before the caller's handler). `aria-pressed` is always set from `isSelected` and overrides any host value. `ToggleButton` renders `<button>`, defaults `type` to `button`, exposes no `name`, `value`, `form` or `type`, and does not pass `isReadOnly`, so `toggle()` never refuses.

### 13.2 Differences from React Aria

| ID | Source behaviour | Keel behaviour | Reason | Affected requirements |
| --- | --- | --- | --- | --- |
| P-1 | `onPress` runs after the toggle; Enter toggles on keyup | Enter toggles on keydown, before `keyup` (D-006, already recorded). The request precedes the commit, as in P-2. | The native click is the activation authority (D-006) | 001, 002 |
| P-2 | The value changes, then `onChange` is called; there is no cancellation | `ui-value-request` is cancelable and comes first. In uncontrolled mode a refusal leaves the value unchanged. | K07 and the checkbox precedent; a host needs to refuse an uncontrolled change | 003 |
| P-3 | Render props `isHovered`, `isPressed`, `isFocused`, `isFocusVisible`, `isDisabled`, `isSelected`, `state` | Tokens (`selected`, `pressed`, `disabled`) and pseudo-classes (`:hover`, `:focus`, `:focus-visible`). No `hovered` or `focused` token. | The shared vocabulary has no hover or focus token; browser state is authoritative (shared rules section 10) | 002, 101 |
| P-4 | `data-selected`, `data-pressed`, `data-disabled`, `data-hovered`, `data-focused`, `data-focus-visible` | Not reproduced. The `selected`, `pressed` and `disabled` tokens replace the first three; nothing in the repository uses the others. | No consumers in this repository; the shared projection replaces them | 101 |
| P-5 | `aria-pressed` set from `isSelected`, overriding a host value | Parity. The same override, and the host value is only restored on destroy. | — | 109 |
| P-6 | `onHoverStart`, `onHoverEnd`, `onHoverChange` with `HoverEvent` | Native `pointerenter` and `pointerleave` listeners; no `HoverEvent` | Not wrapped, as the button family does | 101 |
| P-7 | `PressEvent.continuePropagation()` | Not provided; events bubble normally | The native `click` and bubbling make it unnecessary | 104 |
| P-8 | No `pending` on the toggle | Parity: the source's toggle does not inherit `isPending` | — | 103 |
| P-9 | `isDisabled` takes effect on the next press | Native `disabled` is observed at attach, on attribute mutation, at press start and at `refresh()`. A disabled ancestor `fieldset` is noticed at press start and `refresh()` only. | No browser event for an ancestor change; the button family's O-8 precedent | 004 |
| P-10 | `isReadOnly` exists in `ToggleStateOptions`, but `ToggleButton` never passes it | Parity: no read-only | — | 103 |
| P-11 | `type` is not exposed; always `button` | The controller writes `type="button"` only when absent (button precedent A-1). An explicit `submit` or `reset` is honoured by the browser. The toggle's value never submits either way. | Keeps host markup authoritative; the source never submits, so this is a visible difference when a host writes `submit`. O-6. | 007 |
| P-12 | `slot`, `render`, `className`, `style`, `children` as function, `ToggleButtonContext` | Integration deferred or appearance deferred (8.1) | No React API in this phase | n/a |
| P-13 | `defaultSelected` is read once when the state is created | Parity: later changes do not change the committed value | — | 003 |

### 13.3 Smaller points

- Keel adds `focus()` (O-8) and `data-ui-key` as the group key (O-2). Neither is in the source.
- `type` is a native attribute and the controller writes it only when absent. A host that needs the same pre-upgrade behaviour writes `type="button"` explicitly.
- Enter's keydown timing affects the order of `pressed` and `selected` (5.2). The `pressed` token is cleared on keyup, after the value has changed.

### 13.4 Breaking changes to existing Keel code

None. The family adds new files only. The orchestrator adds the package exports `./behaviours/toggle-button` and `./elements/toggle-button` at integration. If O-1 is accepted, `src/internal/native-button.ts` is added, and the button family must keep its behaviour unchanged (its tests must still pass). The legacy React `ToggleButton` in `src/native/controls.tsx` is not touched (O-12).

### 13.5 Evidence gaps and worker limits

- The brief asks for a full read of the pinned Adobe source and of `tests/browser/foundation.spec.js`. The toggle's own source was read in full. The foundation spec was read by its case titles and its press and value cases, not line by line. The `color-swatch` contract and its code were not read in this draft, because the toggle does not need their shape beyond the structure already used by the button and checkbox contracts. The orchestrator should judge whether those reads are needed before freezing.
- This draft follows the frozen button contract at revision 1 and the integration at `35afcc8`. The base commit `0707a3b` contains both.

## 14. Freeze

Not frozen. The orchestrator decides O-1 to O-12 and P-1 to P-13, then sets `contract-ready` with a contract hash. The worker does not implement until that happens.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit de3a8f2. These amendments override anything above that conflicts with them.

- **A-1 (O-1, shared native-button wiring).** Accepted. Extract the button's behaviour-neutral native-button pieces (the shared claimed-button set, the native `<button>` check, native `disabled` observation, the non-primary release filter and the absent-only `type="button"` default) into `src/internal/native-button.ts`. Do it as the first, separate commit, with `src/behaviours/button/index.ts` importing the module and no behaviour change: every existing `button.spec.js` case must pass unmodified in all three engines before any toggle code is written. The claimed set is shared, so a button and a toggle button can never both own one element; add a case proving the second attach throws. Your allowed paths include `src/internal/native-button.ts` and `src/behaviours/button/index.ts` for this extraction only. Search-field, toolbar and toggle-button-group will reuse the module.
- **A-2.** O-2 to O-12 are approved as recommended. O-3 follows D-057 (one-way adoption, reverse refused with `TypeError`). O-4's precedence is `selected` > `defaultSelected`/`default-selected` > host `aria-pressed` > `false`. O-10: the host-owned test group in cases 005 and 006 is labelled as such in their titles, and toggle-button-group re-verifies both against its real implementation.
- **A-3.** P-1 to P-13 are recorded compatibility differences, not user-approved deviations. Put migration notes for the legacy React `ToggleButton` (untouched, O-12) in `docs/components/toggle-button.md`.
- **A-4.** Every assertion must be able to fail. Use `pointerPress`/`pointerPressAt` (D-047). Run engines one at a time with one worker (D-048) on port 43248.
- **A-5.** Before implementing: delete your untracked draft of this contract, merge `components/implementation` into `comp/toggle-button`, and confirm the frozen hash.

## Orchestrator correction (revision 2)

Recorded at integration of `13e34c2` (extraction `b05328b`).

- **A-R2-1 (CI-1).** The shared press service reports `up` for non-primary releases; `native-button.ts` filters them for both button and toggle button, as the button already did. The press service is unchanged.
- **A-R2-2 (CI-2, CI-3, matrix).** Two rows are added: 011 gains the A-1 case (a button and a toggle button cannot both own one element), and 113 asserts that an empty `data-ui-key` throws `TypeError` (conventions section 3). The matrix is 90 rows, each with its named case.
- **A-R2-3 (CI-4, evidence boundary).** A `data-ui-key` change reattaches the controller; the reattachment itself is not observable in the DOM, so case 113 proves its consequences (value preserved, exactly one request), not the reattach.
- **A-R2-4 (CI-5).** Cases 005 and 006 use a host-owned test group; toggle-button-group re-verifies both against its own implementation.
- **A-R2-5 (CI-6).** BUTTON-008 "an unrelated update does not interrupt a press" logged an extra `up:mouse` once in WebKit under load and passed on rerun; it passed in all three engines in the integrated run (750 per engine with button, calendar and range-calendar). Watched in the full verification run.
