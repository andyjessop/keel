# ColorField implementation contract

Contract ID: `color-field`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 3 formatted colour editor; 4 where channel mechanics require it.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

One colour edit owner separates accepted Color|null from an editable string. Hex mode uses the colour parser; channel mode reuses NumberField editing principles and the colour-channel model. Do not coerce empty/null into black.

Owned public parts: `ColorField`.

Dependencies: `text-field`, `number-field`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-color-field>
  <label for="brand-colour" data-ui-part="label">Brand colour</label>
  <input id="brand-colour" data-ui-part="input" name="brand-colour">
  <span data-ui-part="error" hidden></span>
</ui-color-field>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | Supported string or colour value; semantic changes may return Color or null. |
| `channel / colorSpace` | Without channel, display RGB hex. With channel, edit that supported channel in the specified colour space. |
| `wheelDisabled` | Keel mapping of source isWheelDisabled; applies to channel adjustment and shares focus/availability gating. |
| `name / form and common field options` | Native submitted value, disabled/read-only/required/invalid, validation and reset. |
| `increment/decrement mechanics` | Where present in the source channel integration, reuse number-field adjustment and labels; do not add arbitrary unrelated number options. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Use a framework-independent colour value model with the audited RGB, HSL and HSB spaces, alpha, supported parsing/serialisation, channel ranges, conversions and localised names. Do not import React state hooks to obtain it. Inputs may accept supported strings or colour values; semantic change requests expose a colour value. Parsing does not claim support for every CSS colour syntax. Unsupported strings/configurations need deterministic rejection.
- Keep invalid/incomplete text distinct from accepted colour and null. Commit/blur policy must not silently accept unsupported syntax.
- Changing colour space converts the same intended colour; it does not reinterpret unchanged numeric channels in another space.
- Project channel metadata as hex or the configured channel name, separate from activity/result.
- Input, label, description and errors use the shared native field contract.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

Use resting, editing and detached states with editText, acceptedColour/null and revision. INPUT changes the buffer; COMMIT parses hex or channel data and requests a value; CLEAR requests null; HOST_VALUE/SPACE/CHANNEL invalidates obsolete buffer commits. Reuse the optional repeating adjustment machine; wheel gating is a guard, not an independently mutating callback.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `color-field.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **COLOR-FIELD-001** Edit valid hex values, shorthand/alpha forms only when the parser supports them, partial prefixes and unsupported text; verify deterministic commit/rejection.
- **COLOR-FIELD-002** Clear to empty/null and reset to null/non-null defaults; empty never becomes a valid black value.
- **COLOR-FIELD-003** Exercise every supported channel and colour-space conversion, preserving other channels and alpha.
- **COLOR-FIELD-004** Use blur, Enter and adjustment controls to commit under one policy; ensure one semantic request per operation.
- **COLOR-FIELD-005** Test wheelDisabled, focus gating, disabled/read-only and cancellation during repeated adjustment.
- **COLOR-FIELD-006** Reject a controlled edit and replace colour/channel during editing; a stale blur/step cannot overwrite the accepted snapshot.
- **COLOR-FIELD-007** Verify required/invalid validation and actual submitted field value, including external form and reset.
- **COLOR-FIELD-008** Check channel metadata, accessible labels and error relationships without any visual theme dependency.
- **COLOR-FIELD-009** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **COLOR-FIELD-010** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **COLOR-FIELD-011** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **COLOR-FIELD-012** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **COLOR-FIELD-013** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **COLOR-FIELD-014** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`ColorField`, `ColorFieldProps`, `ColorFieldRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [ColorField.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorField.tsx).
- [useColorFieldState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/useColorFieldState.ts).
- [useColorField.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/color/useColorField.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
