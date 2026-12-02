# ColorPicker implementation contract

Contract ID: `color-picker`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: shared value owner; a DOM boundary only when explicitly useful.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

One composition owner synchronises an accepted colour across registered child editors. The React Aria source provider renders no root DOM element. Keel must not infer a mandatory popup, trigger, dialog or tag. A direct controller on a host boundary is sufficient; a custom element is justified only as an explicit useful lifecycle/property boundary using that same owner.

Owned public parts: `ColorPicker`.

Dependencies: `color-area`, `color-slider`, `color-wheel`, `color-field`, `color-swatch-picker`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<div data-ui-root data-ui-part="color-picker">
  <ui-color-area data-ui-part="area"></ui-color-area>
  <ui-color-slider data-ui-part="channel"></ui-color-slider>
  <ui-color-field data-ui-part="field"></ui-color-field>
</div>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | Supported string/colour channels; semantic change requests return Color. The source uncontrolled default is #000000; a null child value is ignored by the source provider rather than replacing its accepted colour. |
| `child registration` | Register an editor’s channel adapter, subscription and stable identity. Adding/removing children must not create independent accepted colour owners. |
| `popup/editor mode` | Not inherent source ColorPicker options. If a product composition adds these, keep overlay/editor-mode ownership separate from accepted colour. |
| `context/render mapping` | Plain-JavaScript subscriptions/descriptors replace React context/render props. Freeze the small direct API in the orchestrator’s assignment. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Use a framework-independent colour value model with the audited RGB, HSL and HSB spaces, alpha, supported parsing/serialisation, channel ranges, conversions and localised names. Do not import React state hooks to obtain it. Inputs may accept supported strings or colour values; semantic change requests expose a colour value. Parsing does not claim support for every CSS colour syntax. Unsupported strings/configurations need deterministic rejection.
- A child proposes a colour to the single owner; accepted snapshots fan out once with an origin/revision guard. Echoed child updates must not create feedback loops.
- Controlled refusal leaves every child on the accepted value according to its editing-buffer policy.
- The provider has no intrinsic root selector matrix. Project states only on a real explicitly defined owner; do not invent open/loading from an example wrapper.
- Opening or closing a separately composed editor preserves the chosen accepted/draft contract and never invents an automatic value commit.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The owner has ready and detached modes with acceptedColour, childRegistry and revision. CHILD_REQUEST produces one value request; HOST_VALUE or accepted uncontrolled change increments the revision and broadcasts a snapshot. CHILD_ECHO with the current origin/revision is an observation, not a new request. UNREGISTER/DISCONNECT removes subscriptions and invalidates obsolete notifications. Optional popup state remains owned by its overlay.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `color-picker.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **COLOR-PICKER-001** Compose area, slider, wheel, field and swatch picker in plain JavaScript. Editing each updates every other registered editor from one accepted colour.
- **COLOR-PICKER-002** Count request and accepted snapshot notifications during cross-control updates; no feedback loop or duplicate change appears.
- **COLOR-PICKER-003** Reject a controlled child request and later accept another; all children retain or reconcile to the accepted colour consistently.
- **COLOR-PICKER-004** Convert colour space in one editor while another holds an incomplete text buffer; apply the explicit buffer/revision policy without losing channels or alpha.
- **COLOR-PICKER-005** Add/remove/reconnect editors during notification delivery; released subscriptions and old child identities cannot update the new composition.
- **COLOR-PICKER-006** Compose an optional popup around the value owner. Open/close do not change colour unless an explicit draft/commit composition says so.
- **COLOR-PICKER-007** Demonstrate the provider capability without requiring a fake root custom element or React context; document any optional custom element as a thin adapter.
- **COLOR-PICKER-008** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **COLOR-PICKER-009** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **COLOR-PICKER-010** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **COLOR-PICKER-011** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **COLOR-PICKER-012** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **COLOR-PICKER-013** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`ColorPicker`, `ColorPickerProps`, `ColorPickerRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [ColorPicker.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorPicker.tsx).
- [useColorPickerState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/useColorPickerState.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
