# Slider implementation contract

Contract ID: `slider`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 1 native scalar; 4 coordinated multiple thumbs.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The slider owns scalar or ordered-array accepted values. Each thumb has a stable registration/key and an individual accessible name. Native range inputs supply range semantics/form participation; the multi-thumb controller coordinates constraints and gestures. Thumb array index is an API position, not the identity of a recycled node.

Owned public parts: `Slider`, `SliderTrack`, `SliderFill`, `SliderThumb`, `SliderOutput`.

Dependencies: `form`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-slider aria-label="Price range">
  <output data-ui-part="output"></output>
  <div data-ui-part="track">
    <div data-ui-part="fill"></div>
    <input data-ui-part="thumb" type="range" name="minimum" aria-label="Minimum price">
    <input data-ui-part="thumb" type="range" name="maximum" aria-label="Maximum price">
  </div>
</ui-slider>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | Scalar number or number[]; callback/request shape follows the selected scalar/array contract. |
| `minValue / maxValue / step` | Defaults 0, 100 and 1. Keep limits, snapping and non-crossing/ordering constraints in one value policy. |
| `orientation` | horizontal default or vertical, with direction-sensitive movement. |
| `formatOptions / locale` | Formatted output and accessible value text use the accepted values. |
| `thumb index / name / form / disabled` | Per-thumb index defaults to 0 in source. Names and form association belong to each actual input; group disabled and thumb disabled combine. |
| `fill offset` | Source default 0. Fill geometry is derived data; it is not a value owner. |
| `change end` | Distinguish continuous accepted value requests from one terminal adjustment notification. Freeze the DOM event mapping in the assignment. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Keyboard, pointer and track press use the same numeric policy. Track press chooses a permitted thumb according to the source-derived rule.
- Thumb identity remains stable when values meet. A thumb cannot silently swap labels/names with another thumb.
- Project applicable disabled state and orientation; transient dragging needs the approved specialised projection, not activity=working.
- The no-theme test phase still requires functional measurable geometry under the shared testing policy. Do not satisfy pointer tests by calling internal setters.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The gesture owner has idle, dragging and detached states. POINTER_START selects a thumb and records current geometry/session; MOVE requests a clamped/snapped value; RELEASE emits one terminal notification; CANCEL/LOST_CAPTURE/DISABLE/DISCONNECT ends the session under the explicit final-value policy. Keyboard adjustment shares the accepted value owner with an explicit adjustment-end boundary.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `slider.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **SLIDER-001** Exercise scalar, two-thumb and at least three-thumb values, including equal/adjacent values and both limits.
- **SLIDER-002** Cross horizontal/vertical with LTR/RTL for keyboard and pointer movement; assert numeric and accessible value text agreement.
- **SLIDER-003** Test step snapping, fractional/nonzero minima, track presses around equidistant thumbs and disabled thumbs.
- **SLIDER-004** Prevent disallowed crossing while retaining thumb identity, name, focus and submitted value.
- **SLIDER-005** Observe continuous change requests and exactly one change-end for completed pointer/keyboard adjustments; cancellation follows its separately documented rule.
- **SLIDER-006** Resize or move the track during a drag, lose pointer capture, disable the control and disconnect. No old geometry/session may affect a replacement.
- **SLIDER-007** Reject a controlled drag update, accept a later one and replace values externally during a session; no stale accepted snapshot overwrites the host.
- **SLIDER-008** Submit per-thumb names using FormData, including disabled controls and reset to scalar/array defaults.
- **SLIDER-009** Check Label, output, fill and each thumb’s relationships. Derived fill/output do not become competing value owners.
- **SLIDER-010** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **SLIDER-011** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **SLIDER-012** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **SLIDER-013** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **SLIDER-014** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **SLIDER-015** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`Slider`, `SliderProps`, `SliderTrack`, `SliderTrackProps`, `SliderFill`, `SliderFillProps`, `SliderThumb`, `SliderThumbProps`, `SliderOutput`, `SliderOutputProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [Slider.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Slider.tsx).
- [useSliderState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/slider/useSliderState.ts).
- [useSlider.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/slider/useSlider.ts).
- [useSliderThumb.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/slider/useSliderThumb.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
