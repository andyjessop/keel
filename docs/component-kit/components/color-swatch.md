# ColorSwatch implementation contract

Contract ID: `color-swatch`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 1 or 2 native presentation; optional bounded dynamic binding.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

A swatch displays and names a colour; it has no selection owner, activation behaviour or form value. Static native markup needs no machine. A dynamic binding, if required, owns only reconciliation of accepted colour data and its accessible description.

Owned public parts: `ColorSwatch`.

Dependencies: shared foundation only.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<span data-ui-part="swatch" role="img" aria-label="Brand blue">
  <svg width="24" height="24" aria-hidden="true"><rect width="24" height="24" fill="#336699"></rect></svg>
</span>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `color` | Supported string or colour value. The source has a display colour, not value/defaultValue selection channels. |
| `colorName` | Optional localised/domain-specific accessible colour name overriding generated description. |
| `decorative use` | A host may hide a redundant decorative representation while retaining the actual control’s accessible name. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Use a framework-independent colour value model with the audited RGB, HSL and HSB spaces, alpha, supported parsing/serialisation, channel ranges, conversions and localised names. Do not import React state hooks to obtain it. Inputs may accept supported strings or colour values; semantic change requests expose a colour value. Parsing does not claim support for every CSS colour syntax. Unsupported strings/configurations need deterministic rejection.
- Do not create selected/checked/pressed state or a tab stop merely because the swatch looks interactive.
- Alpha contributes to the meaningful colour description. A decorative background does not change semantic colour data.
- Native SVG fill attributes can represent data without importing a stylesheet; appearance design and checkerboard decoration remain outside this phase.
- A surrounding swatch picker item owns selection and focus, not this display part.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

Static swatches have no added interaction lifecycle. If a dynamic adapter is needed, use attached/detached modes: HOST_COLOUR computes display/name data and reconciles owned output; DESTROY releases any subscriptions. Parsing/formatting remains a pure utility. No fabricated asynchronous activity or value-request event is required.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `color-swatch.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **COLOR-SWATCH-001** Display representative RGB/HSL/HSB inputs and supported alpha values; accessible description and accepted colour data agree.
- **COLOR-SWATCH-002** Override the generated colour name and update it dynamically without losing host naming relationships.
- **COLOR-SWATCH-003** Represent an entirely transparent colour and a partially transparent colour meaningfully; alpha is not discarded.
- **COLOR-SWATCH-004** Place a swatch inside a picker item and as a decorative duplicate. It adds no extra focus stop or selection notification.
- **COLOR-SWATCH-005** Reject unsupported strings deterministically without inventing a valid colour; no selection/form API appears.
- **COLOR-SWATCH-006** Update/destroy an optional dynamic binding and preserve later host content/attribute changes.
- **COLOR-SWATCH-007** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **COLOR-SWATCH-008** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **COLOR-SWATCH-009** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **COLOR-SWATCH-010** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **COLOR-SWATCH-011** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **COLOR-SWATCH-012** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`ColorSwatch`, `ColorSwatchProps`, `ColorSwatchRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [ColorSwatch.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorSwatch.tsx).
- [useColorSwatch.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/color/useColorSwatch.ts).
- [Color.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/Color.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
