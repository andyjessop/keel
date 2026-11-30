# ColorWheel implementation contract

Contract ID: `color-wheel`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 4 angular interaction.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

One hue adjustment owner converts pointer angle into a channel value and reuses the colour model/ColorThumb. The SVG example provides native measurable geometry without a stylesheet. The host owns the drawing/parts; the controller owns the angle calculation and semantic input synchronisation.

Owned public parts: `ColorWheel`, `ColorWheelTrack`.

Dependencies: `color-area`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-color-wheel aria-label="Hue">
  <svg data-ui-part="track" width="200" height="200" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="80"></circle></svg>
  <input type="range" data-ui-part="input" name="hue" aria-label="Hue">
  <span data-ui-part="thumb"></span>
</ui-color-wheel>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | HSL or HSB colour values. Audited default colour is hsl(0, 100%, 50%). Preserve saturation/lightness/brightness and alpha. |
| `outerRadius / innerRadius` | Required geometry in the source contract. Validate order, nonnegative radii and usable dimensions; define degenerate-track behaviour. |
| `disabled / name / form` | Availability and semantic hue input form participation. |
| `change end` | Continuous colour changes versus one terminal adjustment notification. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Use a framework-independent colour value model with the audited RGB, HSL and HSB spaces, alpha, supported parsing/serialisation, channel ranges, conversions and localised names. Do not import React state hooks to obtain it. Inputs may accept supported strings or colour values; semantic change requests expose a colour value. Parsing does not claim support for every CSS colour syntax. Unsupported strings/configurations need deterministic rejection.
- Hue wraps at the angular boundary. Pointer position, keyboard changes, accessible text and serialisation must use the same angular convention.
- Measure current centre/radius; a resize or disconnected/zero-sized track cannot reuse stale geometry.
- Inner/outer radius values are functional geometry, not theme tokens. Do not infer behaviour from a screenshot or colour gradient alone.
- Other colour channels remain unchanged by hue adjustment.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

Use idle, dragging and detached gesture states with centre, radii, starting colour and session generation. POINTER_START validates geometry; MOVE converts angle to hue; KEY_ADJUST uses the same range/wrap model; RELEASE/CANCEL/DISCONNECT terminate explicitly. Geometry/value changes invalidate stale measured sessions before accepting new events.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `color-wheel.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **COLOR-WHEEL-001** Use HSL and HSB values, default colour and explicit alpha; only hue changes during adjustment.
- **COLOR-WHEEL-002** Drag across every angular quadrant and the wrap boundary in both directions; compare with keyboard and serialised hue.
- **COLOR-WHEEL-003** Test valid thin/thick rings and invalid/zero/negative/reversed radii under deterministic configuration rules.
- **COLOR-WHEEL-004** Resize/move the track while dragging, temporarily remove it or give it zero usable geometry; never commit NaN or stale coordinates.
- **COLOR-WHEEL-005** Reject controlled hue changes and replace colour mid-drag; previous sessions cannot overwrite current accepted channels.
- **COLOR-WHEEL-006** Test disabled, pointer loss, cancellation and disconnect; terminal notifications and resource release occur exactly as specified.
- **COLOR-WHEEL-007** Submit/reset hue input values and verify accessible name/limits/value text without loading appearance CSS.
- **COLOR-WHEEL-008** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **COLOR-WHEEL-009** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **COLOR-WHEEL-010** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **COLOR-WHEEL-011** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **COLOR-WHEEL-012** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **COLOR-WHEEL-013** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`ColorWheel`, `ColorWheelProps`, `ColorWheelRenderProps`, `ColorWheelTrack`, `ColorWheelTrackProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [ColorWheel.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorWheel.tsx).
- [useColorWheel.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/color/useColorWheel.ts).
- [useColorWheelState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/useColorWheelState.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
