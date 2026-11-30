# CheckboxGroup implementation contract

Contract ID: `checkbox-group`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 2 native composition; 3 coordinated group.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The group owns an array/set of selected submitted string values and group validation. Child checkboxes register their stable values. Native input parts retain checkbox interaction and form participation; there is no radio-style exclusive focus owner.

Owned public parts: `CheckboxGroup`.

Dependencies: `checkbox`, `form`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-checkbox-group>
  <fieldset><legend data-ui-part="label">Channels</legend>
    <label><input data-ui-part="item" type="checkbox" name="channels" value="email"> Email</label>
    <label><input data-ui-part="item" type="checkbox" name="channels" value="sms"> SMS</label>
  </fieldset>
  <span data-ui-part="error" hidden></span>
</ui-checkbox-group>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | Selected string[] channels. Normalise stable unique membership without treating DOM order as identity. |
| `required` | At least one eligible item must be selected. Do not make every child checkbox individually required. |
| `disabled / readOnly` | Group constraints combine with item constraints; document which field owns each displayed message. |
| `invalid / validate / validationBehavior / validationErrors` | Group validation and server errors through the shared form contract. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Use group/fieldset semantics, a group name and separate group/item descriptions as needed.
- Keep each ordinary enabled checkbox in its native tab order; arrow movement must not be substituted from RadioGroup.
- Project invalid on the group when the group fails validation. Do not automatically mark every item invalid.
- Preserve selected host values absent from a temporary DOM subset until the explicit collection/value policy removes them; do not silently discard controlled data.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The group owner has ready and detached lifecycle modes. ITEM_REQUEST computes the next selected set, checks read-only/disabled/group rules and requests or commits once. HOST_VALUE replaces the accepted set. ITEMS_CHANGED updates registration/focus relationships without acquiring controlled selection. RESET restores defaults under the shared ownership contract.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `checkbox-group.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **CHECKBOX-GROUP-001** Select multiple values in different orders, deselect one and compare DOM, accepted array/set and repeated FormData names.
- **CHECKBOX-GROUP-002** Required validation accepts one selection, rejects none and never requires all items.
- **CHECKBOX-GROUP-003** Tab and Shift+Tab traverse ordinary checkboxes; native Space toggles only the focused eligible checkbox.
- **CHECKBOX-GROUP-004** Combine group disabled/read-only with independently disabled children; demonstrate correct form inclusion and mutation guards.
- **CHECKBOX-GROUP-005** Remove/reinsert selected and unselected items, supply controlled values absent from current markup and reject duplicate item values.
- **CHECKBOX-GROUP-006** Group and item descriptions coexist; invalid group messages do not corrupt each child’s accessible name.
- **CHECKBOX-GROUP-007** Reset after uncontrolled changes and after server validation errors; test controlled reset refusal and acceptance.
- **CHECKBOX-GROUP-008** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **CHECKBOX-GROUP-009** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **CHECKBOX-GROUP-010** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **CHECKBOX-GROUP-011** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **CHECKBOX-GROUP-012** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **CHECKBOX-GROUP-013** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`CheckboxGroup`, `CheckboxGroupProps`, `CheckboxGroupRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [Checkbox.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Checkbox.tsx).
- [useCheckboxGroup.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/checkbox/useCheckboxGroup.ts).
- [useCheckboxGroupState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/checkbox/useCheckboxGroupState.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
