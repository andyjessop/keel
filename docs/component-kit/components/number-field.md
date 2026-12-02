# NumberField implementation contract

Contract ID: `number-field`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 1 native simple case; 3 or 4 locale-aware editor.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The number owner separates committed numeric value from an editable locale-specific string. Native input editing remains intact. Increment/decrement buttons, keyboard and wheel adjust the same numeric model. Number parsing/formatting is a shared utility, not parseFloat with cosmetic formatting.

Owned public parts: `NumberField`.

Dependencies: `text-field`, `button`, `group`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-number-field>
  <label for="quantity" data-ui-part="label">Quantity</label>
  <div data-ui-part="group">
    <button type="button" data-ui-part="decrement" aria-label="Decrease quantity">−</button>
    <input id="quantity" data-ui-part="input" name="quantity" inputmode="decimal">
    <button type="button" data-ui-part="increment" aria-label="Increase quantity">+</button>
  </div>
  <span data-ui-part="error" hidden></span>
</ui-number-field>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | Number channels; empty may be represented by NaN according to the audited state contract. Define serialisation of empty separately from the numeric JavaScript value. |
| `minValue / maxValue / step` | Numeric limits and step. Step base is the supplied minimum, otherwise zero. Validate invalid configuration explicitly. |
| `commitBehavior` | snap by default; clamp/snap on commit. validate preserves out-of-range/off-step values for validation; configured formatter rounding can still occur. |
| `formatOptions / locale` | Intl number format and matching locale parser, including decimal, percent/currency and supported numbering systems. |
| `wheelDisabled` | Keel mapping for source isWheelDisabled. Wheel adjustment is also blocked when disabled/read-only or outside the field focus region. |
| `increment/decrement labels and common field options` | Expose source label overrides at the correct button parts; support applicable form/validation options. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Keep partial sign/decimal text and empty editing distinct from a committed number; do not snap after every keystroke.
- Input semantics, accessible numeric values and formatted text describe the same accepted value. Define behaviour while the edit buffer is incomplete.
- Use the same commit policy for blur, Enter and stepper actions; prevent two commits from one interaction.
- Pointer repeat belongs to a cancellable timer owner and stops on release, cancellation, disable, limit or disconnect as the policy requires.
- Invalid numeric value is field invalidity, not data-ui-result=error.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The editor has resting, editing and detached states with editText, acceptedNumber, baseline and revision. INPUT changes the buffer; COMMIT parses and applies snap/validate; INCREMENT/DECREMENT commit through one policy; HOST_VALUE invalidates obsolete buffered work. Repeating adjustment has its own idle/repeating flat machine with timer identity and termination events.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `number-field.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **NUMBER-FIELD-001** Edit partial minus signs, decimal separators, whitespace/empty values and valid numbers; formatting does not prematurely destroy an editable prefix.
- **NUMBER-FIELD-002** Cross min/max boundaries under snap and validate, including nonzero/negative minima, fractional steps and values exactly on a boundary.
- **NUMBER-FIELD-003** Verify step alignment starts at minValue when supplied and zero otherwise; compare formatter rounding with validation policy.
- **NUMBER-FIELD-004** Exercise locale decimal/grouping symbols, percent/currency formatting, non-Latin digits and pasted text using the supported parser contract.
- **NUMBER-FIELD-005** Use increment/decrement buttons, Arrow keys, Home/End/Page commands where source-supported and wheel adjustment; all converge on one numeric scale.
- **NUMBER-FIELD-006** Test wheelDisabled and focus-region gating, then read-only/disabled during a repeated pointer step. No timer continues after release/disconnect.
- **NUMBER-FIELD-007** A host replacement during an edit invalidates an obsolete blur or Enter commit. Controlled rejection preserves accepted number and the defined buffer policy.
- **NUMBER-FIELD-008** Test NaN/empty, required validation, native/aria validation and real form serialisation without substituting zero for empty.
- **NUMBER-FIELD-009** Test form reset, label/stepper names and exactly one semantic notification for each accepted operation.
- **NUMBER-FIELD-010** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **NUMBER-FIELD-011** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **NUMBER-FIELD-012** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **NUMBER-FIELD-013** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **NUMBER-FIELD-014** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **NUMBER-FIELD-015** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`NumberField`, `NumberFieldProps`, `NumberFieldRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [NumberField.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/NumberField.tsx).
- [useNumberFieldState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/numberfield/useNumberFieldState.ts).
- [useNumberField.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/numberfield/useNumberField.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
