# Button implementation contract

Contract ID: `button`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 1 native; 3 for enhanced press/pending.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

Keep a native button as the semantic and form owner. A bounded controller owns only enhanced press/focus handling and projections. The host owns pending work and its outcome. Do not add a custom element merely to replace a native button.

Owned public parts: `Button`.

Dependencies: shared foundation only.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<button type="button" data-ui-part="button">Save</button>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `type` | Native button, submit or reset. The Keel enhanced button defaults to button, matching the audited source; bare HTML retains its native default. |
| `pending` | Boolean host-owned pending condition. Retain focusability while suppressing repeated activation and hover processing; it is distinct from disabled. |
| `disabled` | Use native disabled for ordinary disabled buttons; pending alone does not set it. |
| `autoFocus / excludeFromTabOrder / preventFocusOnPress` | Independent focus policies. Preserve a usable accessible name and normal keyboard activation. |
| `name / value / form and submit overrides` | Native button facilities on the button itself. Preserve submitter identity in FormData and submit events. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Map pending to data-ui-activity="working" on the enhanced action. Result remains none until the operation owner supplies an actual outcome.
- One completed activation produces one ui-action notification under the shared event contract. Keep press start, end, up and change distinguishable in the event mapping; press-up may occur when the gesture began elsewhere.
- Preserve native keyboard, mouse, touch and virtual activation. Prevent the controller and native click from dispatching two actions.
- Expose transient pressed on the button. Native focus/hover pseudo-classes remain available; required normalised observations must be derived from the interaction service.
- A pending status/indicator remains in the accessibility tree. An appearance delay must not delay the semantic pending announcement.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The press owner has idle, pressedInside, pressedOutside and detached states. PRESS_START enters pressedInside when activation is permitted; POINTER_LEAVE/ENTER move between press states; RELEASE activates only when the release is accepted by the press contract; CANCEL, disable, pending and disconnect end the press and release resources. Host pending is authoritative context, not a local promise which the button starts or finishes. Specify keyboard repeat and synthetic click suppression explicitly.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `button.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **BUTTON-001** Mouse press/release, Enter, Space, touch and programmatic native click each produce exactly one action; Space scrolling and Enter repeat follow the declared native/normalised contract.
- **BUTTON-002** Press inside, leave, re-enter and release; also release outside, cancel pointer, begin outside then release inside. Assert every press callback phase and the accepted activation count.
- **BUTTON-003** Change disabled or pending during a press. It cannot activate afterwards; pending retains an already focused button and remains discoverable by keyboard.
- **BUTTON-004** Submit and reset buttons preserve native form behaviour, associated external form, submitter name/value and submission overrides. An ordinary button does not submit.
- **BUTTON-005** Combine auto-focus, excluded tab order and prevented pointer focus with enabled/disabled/pending states; keyboard and virtual activation must remain correctly gated.
- **BUTTON-006** Enter pending and leave it after success, error and cancellation supplied by the host. Assert activity/result projections independently and ensure the button never invents a success from a returned callback.
- **BUTTON-007** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **BUTTON-008** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **BUTTON-009** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **BUTTON-010** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **BUTTON-011** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **BUTTON-012** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`Button`, `ButtonProps`, `ButtonRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [Button.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Button.tsx).
- [useButton.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/button/useButton.ts).
- [usePress.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/usePress.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
