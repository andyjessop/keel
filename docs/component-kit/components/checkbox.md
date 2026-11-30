# Checkbox implementation contract

Contract ID: `checkbox`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 1 native; 2 field composition; 3 enhanced ownership.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The native checkbox supplies checkbox semantics and form participation. The field owner coordinates checked value, optional mixed presentation, validation and descriptions. CheckboxButton names the interactive input part; it is not an HTML button. Implement the separated field/control responsibilities; retain compact source mapping for compatibility rather than copying its deprecated shape.

Owned public parts: `Checkbox`, `CheckboxField`, `CheckboxButton`.

Dependencies: `form`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-checkbox>
  <label><input data-ui-part="input" type="checkbox" name="terms" value="accepted"> Accept terms</label>
  <span data-ui-part="description" id="terms-help">Required for submission.</span>
  <span data-ui-part="error" id="terms-error" hidden></span>
</ui-checkbox>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `checked / defaultChecked` | Boolean selection channels. This is Keel policy mapping source isSelected/defaultSelected; default unchecked. |
| `indeterminate` | Presentation override kept separately from checked. It does not define an automatic three-state cycle. |
| `value / name / form` | Submitted native string and association, distinct from the checked boolean. |
| `disabled / readOnly / required / invalid / validate / validationBehavior` | Field availability and validation. Native validation by default through Form inheritance; aria mode does not rely on native blocking. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Project checked from accepted boolean and mixed from indeterminate on the actual semantic control and appropriate field subject.
- The host may keep indeterminate true after activation; restore the native input’s indeterminate property after browser activation according to the accepted snapshot.
- Read-only checkboxes need an explicit event guard because HTML checkbox readonly is not native enforcement. Preserve the agreed focus/inspection contract.
- Label activation, descriptions and displayed errors target the real input. Preserve pre-existing described-by tokens.
- Required means this checkbox must be selected; it is distinct from the CheckboxGroup nonempty rule.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The field owner has ready and detached modes with checked, indeterminate and validation display as context. NATIVE_CHANGE or ACTIVATE requests a boolean if editable; controlled rejection restores accepted native checked/indeterminate state. HOST_VALUE, FORM_RESET and VALIDATE have explicit transitions. Native default activation and change processing cannot create duplicate requests.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `checkbox.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **CHECKBOX-001** Test checked/unchecked crossed with mixed/unmixed. User activation changes only the accepted boolean policy and never creates a three-value cycle.
- **CHECKBOX-002** Click the input and its label, press Space and use native click. Each produces one request and correct checked semantics.
- **CHECKBOX-003** Test disabled versus read-only: focusability, mutation, validation and submitted values differ according to the contract.
- **CHECKBOX-004** Submit a form with selected/unselected, disabled, required and external-form cases. The submitted string value never becomes the boolean API value.
- **CHECKBOX-005** Test native and aria validation, synchronous validation messages and server errors; changing invalid does not set result=error.
- **CHECKBOX-006** Reset uncontrolled checked defaults and mixed presentation; controlled reset produces the shared reset request and awaits acceptance.
- **CHECKBOX-007** Reject a controlled label activation after the browser default action. The DOM and FormData still reflect the accepted state.
- **CHECKBOX-008** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **CHECKBOX-009** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **CHECKBOX-010** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **CHECKBOX-011** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **CHECKBOX-012** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **CHECKBOX-013** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`Checkbox`, `CheckboxField`, `CheckboxButton`, `CheckboxProps`, `CheckboxFieldProps`, `CheckboxButtonProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [Checkbox.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Checkbox.tsx).
- [useCheckbox.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/checkbox/useCheckbox.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
