# Group implementation contract

Contract ID: `group`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 2 semantic composition; 3 observed interaction.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

Group describes a semantic or presentational boundary. When enhanced, one binding observes hover/focus-within and projects the supplied availability/validity conditions. Group does not invent a value or disable unrelated descendants merely because its own disabled flag is true.

Owned public parts: `Group`.

Dependencies: shared foundation only.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<div role="group" aria-label="Date controls" data-ui-part="group">
  <input aria-label="Date">
  <button type="button">Choose date</button>
</div>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `role` | group by default, region for a named landmark-worthy region, or presentation for visual-only grouping. |
| `disabled / readOnly / invalid` | Conditions belonging to the group. Propagation into descendant controls must be explicitly owned by a field/composite contract, never assumed. |
| `accessible name and description` | Native aria-label/labelledby/describedby facilities on the group where the chosen role requires them. |
| `hover/focus observations` | Normalised group-boundary notifications and projections, without replacing the document’s focus authority. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Internal focus movement keeps focus-within true; only leaving all owned descendants ends the group focus boundary.
- Region requires a usable name. Presentation must not erase interactive descendants’ semantics.
- Do not treat Group as a native fieldset that automatically disables descendant form controls.
- Use native :focus-within where sufficient; any normalised signal must be a projection of observations, not a second focus model.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

An enhanced group has attached/detached lifecycle modes. FOCUS_ENTER/LEAVE and pointer observations update derived boundary information only after checking relatedTarget and nested-owner rules. HOST_OPTIONS projects declared invalid/disabled/read-only context. No selected-value state or network activity is manufactured.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `group.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **GROUP-001** Render group, region and presentation roles with appropriate naming and verify descendants retain their own roles.
- **GROUP-002** Move focus input to button to outside; group focus/blur occurs only at entry/exit and focus-within stays correct during internal movement.
- **GROUP-003** Compare group disabled/read-only/invalid metadata with native fieldset disabled behaviour; unrelated child inputs must not be disabled by implication.
- **GROUP-004** Exercise pointer entry/leave across nested descendants, touch synthesis and disabled observations under the shared normalisation policy.
- **GROUP-005** Detach the focused descendant and replace the group during a pending observation; no stale focus flag or listener survives.
- **GROUP-006** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **GROUP-007** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **GROUP-008** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **GROUP-009** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **GROUP-010** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **GROUP-011** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`Group`, `GroupProps`, `GroupRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [Group.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Group.tsx).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
