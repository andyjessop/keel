# ToggleButton implementation contract

Contract ID: `toggle-button`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 3.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

A native button and its toggle controller own one boolean selection channel when standalone. Inside ToggleButtonGroup, the group owns selection and the item is an adapter. The current press gesture and persistent selected value remain separate.

Owned public parts: `ToggleButton`.

Dependencies: `button`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<button type="button" data-ui-part="toggle" aria-pressed="false">Bold</button>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `selected / defaultSelected` | Boolean controlled/uncontrolled selection; default false. Keel spelling maps source isSelected/defaultSelected. |
| `id` | Stable group item key in a group. A standalone DOM id remains a DOM identity, not a second selected-value owner. |
| `disabled and inherited press/focus options` | Apply only options actually exposed by ToggleButton. Button.pending is not inherited by this source family. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Use aria-pressed for a standalone committed toggle value and selected for its public token. Use pressed only during the gesture. In a single-selection ToggleButtonGroup, the group supplies role=radio and aria-checked instead of aria-pressed.
- A standalone accepted activation requests the opposite boolean. Controlled refusal leaves aria-pressed and selected unchanged.
- Never let an item and its enclosing group both commit the same selection; route activation to the assigned owner.
- Do not add pending semantics by treating Button and ToggleButton as identical APIs.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The toggle owner has ready and detached attachment modes; selected is context. ACTIVATE requests a boolean when enabled; accepted uncontrolled changes update context, while controlled changes wait for HOST_VALUE. The press owner is the shared small flat press machine. Group attachment switches the selection authority explicitly, never by competing watchers.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `toggle-button.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **TOGGLE-BUTTON-001** Toggle false to true and true to false by mouse, Space and Enter, with exactly one value request per action.
- **TOGGLE-BUTTON-002** Keep selected true while no press is active, then press an already selected button. Assert selected and pressed remain independent.
- **TOGGLE-BUTTON-003** Reject and accept controlled changes, including a synchronous host replacement during the request event.
- **TOGGLE-BUTTON-004** Disable during pointer or keyboard press; no late release toggles the value.
- **TOGGLE-BUTTON-005** Attach to a group and verify the item emits no independent duplicate commit; stable key changes require a documented re-registration.
- **TOGGLE-BUTTON-006** Remove a grouped item during activation and recreate it with the same key. The old handle cannot change the replacement.
- **TOGGLE-BUTTON-007** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **TOGGLE-BUTTON-008** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **TOGGLE-BUTTON-009** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **TOGGLE-BUTTON-010** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **TOGGLE-BUTTON-011** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **TOGGLE-BUTTON-012** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`ToggleButton`, `ToggleButtonProps`, `ToggleButtonRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [ToggleButton.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ToggleButton.tsx).
- [useToggleButton.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/button/useToggleButton.ts).
- [useToggleState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/toggle/useToggleState.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
