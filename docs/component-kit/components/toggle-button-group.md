# ToggleButtonGroup implementation contract

Contract ID: `toggle-button-group`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 4.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The group owns a selected key set and coordinated focus. Child toggle parts own native activation only. Host-owned keys remain stable across insertion, removal and reordering.

Owned public parts: `ToggleButtonGroup`.

Dependencies: `toggle-button`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-toggle-button-group aria-label="Text alignment">
  <button type="button" data-ui-part="toggle" data-ui-value="left">Left</button>
  <button type="button" data-ui-part="toggle" data-ui-value="right">Right</button>
</ui-toggle-button-group>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `selectedKeys / defaultSelectedKeys` | Iterable keys at the boundary, accepted snapshot normalised to a set. Separate controlled/default channels. |
| `selectionMode` | single (default) or multiple. A single-mode set contains at most one key. |
| `disallowEmptySelection` | Default false. When true, an attempted deselection cannot empty an established selection; define initial empty data and item removal separately. |
| `orientation` | horizontal (default) or vertical; direction comes from the DOM/locale contract. |
| `disabled` | Group-wide availability combines with each item’s own disabled state. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Project selected on selected items, not a meaningless group selected flag. Single mode uses role=radiogroup and item role=radio with aria-checked; multiple mode uses toolbar semantics and toggle items with aria-pressed. Preserve this source distinction.
- Roving focus respects orientation and RTL. Focus movement and selected-set changes remain independently owned.
- An item registration collision is a contract error; index position is not identity.
- Selection-indicator movement is presentational and cannot delay or become the accepted selection owner.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The group has ready and detached lifecycle states with selectedKeys, activeKey and item registry as context. NAVIGATE changes focus under the declared keyboard strategy; ACTIVATE requests the next selected set after selectionMode and empty-selection guards; ITEMS_CHANGED reconciles focus and accepted selection without inventing host acceptance. Child press sessions remain separate flat machines.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `toggle-button-group.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **TOGGLE-BUTTON-GROUP-001** Exercise single and multiple selection with zero, one and several items, including nonempty-selection enforcement.
- **TOGGLE-BUTTON-GROUP-002** Exercise horizontal/vertical with LTR/RTL arrows, Home/End and disabled items; verify one sequential tab stop and the declared wrapping rule.
- **TOGGLE-BUTTON-GROUP-003** Reject controlled selection after focus moves; focus can move while committed aria-checked or aria-pressed values stay unchanged according to selection mode.
- **TOGGLE-BUTTON-GROUP-004** Disable the group versus one item and ensure all native activation methods follow the same availability rules.
- **TOGGLE-BUTTON-GROUP-005** Remove the active, selected or last enabled item and then reorder/reinsert items. Verify the explicit focus/selection recovery policy.
- **TOGGLE-BUTTON-GROUP-006** Use a selection indicator and interrupt its presentation. Committed values and events remain independent of animation completion. Assert single-mode radiogroup/radio/aria-checked and multiple-mode toolbar/toggle/aria-pressed semantics; changing the declared mode reconciles roles and removes obsolete state attributes under the frozen mode-change policy.
- **TOGGLE-BUTTON-GROUP-007** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **TOGGLE-BUTTON-GROUP-008** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **TOGGLE-BUTTON-GROUP-009** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **TOGGLE-BUTTON-GROUP-010** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **TOGGLE-BUTTON-GROUP-011** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **TOGGLE-BUTTON-GROUP-012** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`ToggleButtonGroup`, `ToggleButtonGroupProps`, `ToggleButtonGroupRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [ToggleButtonGroup.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ToggleButtonGroup.tsx).
- [useToggleGroupState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/toggle/useToggleGroupState.ts).
- [useToggleButtonGroup.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/button/useToggleButtonGroup.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
