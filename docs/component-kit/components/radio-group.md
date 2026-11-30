# RadioGroup implementation contract

Contract ID: `radio-group`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 2 native radio composition; 3 or 4 enhanced coordination.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

One group owns string|null selection. A RadioField/RadioButton is an item part, not an independent selection owner. Use native same-name radios and fieldset/legend where these fulfil the contract. Source compact Radio is deprecated; implement the separated field and interactive roles.

Owned public parts: `RadioGroup`, `Radio`, `RadioField`, `RadioButton`.

Dependencies: `form`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-radio-group>
  <fieldset><legend data-ui-part="label">Delivery</legend>
    <label><input data-ui-part="radio" type="radio" name="delivery" value="standard"> Standard</label>
    <label><input data-ui-part="radio" type="radio" name="delivery" value="express"> Express</label>
  </fieldset>
  <span data-ui-part="error" hidden></span>
</ui-radio-group>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | String or null; uncontrolled initial value is null. At most one item is checked; do not auto-select merely because required is true. |
| `orientation` | vertical by default, or horizontal. Keyboard policy must be reconciled with native radio behaviour and RTL. |
| `name / form` | Native group submission name and external association on radio inputs. |
| `disabled / readOnly / required / invalid / validate / validationBehavior` | Group validation and availability, plus item disabled constraints. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Project checked on the selected radio; the group’s value remains data. Use native checked semantics, not aria-selected.
- Keep group and item naming/descriptions distinct. Group focus/blur differs from internal movement between radios.
- A read-only radio group retains its inspection/focus behaviour while refusing mutation; native disabled removes the applicable interaction.
- Controlled refusal must reconcile the browser’s default checked changes across the whole group.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The group owner has ready and detached modes, with acceptedValue, activeItem and registry as context. ACTIVATE and permitted ARROW_NAVIGATE request the chosen string; HOST_VALUE may set null. REQUIRED_VALIDATE checks emptiness but never transitions selection. Registry changes recover focus through the frozen policy without pretending host acceptance.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `radio-group.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **RADIO-GROUP-001** Begin with no selection, then select each item. Required alone does not select; one accepted value yields exactly one checked input.
- **RADIO-GROUP-002** Exercise Tab/Shift+Tab entry, all arrow keys, horizontal/vertical, LTR/RTL and disabled items according to the compiled source/native strategy.
- **RADIO-GROUP-003** Reject a controlled arrow or label change and verify all native checked states return to the accepted value without duplicate notifications.
- **RADIO-GROUP-004** Compare disabled, read-only and required effects on focus, validation and FormData, including external form association.
- **RADIO-GROUP-005** Remove the selected/active item or disable the last enabled item; use the explicit selection and focus recovery policy.
- **RADIO-GROUP-006** Reset to null and to a non-null default; controlled reset sends a request and does not auto-commit.
- **RADIO-GROUP-007** Move focus between two group items and then outside; group focus/blur notifications occur at the boundary, not for every internal move.
- **RADIO-GROUP-008** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **RADIO-GROUP-009** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **RADIO-GROUP-010** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **RADIO-GROUP-011** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **RADIO-GROUP-012** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **RADIO-GROUP-013** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`RadioGroup`, `Radio`, `RadioField`, `RadioButton`, `RadioGroupProps`, `RadioFieldProps`, `RadioButtonProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [RadioGroup.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/RadioGroup.tsx).
- [useRadioGroupState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/radio/useRadioGroupState.ts).
- [useRadioGroup.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/radio/useRadioGroup.ts).
- [useRadio.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/radio/useRadio.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
