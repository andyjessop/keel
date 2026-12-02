# ColorArea implementation contract

Contract ID: `color-area`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 4 two-axis interaction.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

One accepted colour owner edits two channels. The pointer session owns its axis geometry and cancellation; native semantic channel inputs preserve keyboard/form interaction. This assignment owns the shared ColorThumb binding consumed by ColorSlider and ColorWheel. Colour values/parsing are a shared pure capability, not owned by a React provider.

Owned public parts: `ColorArea`, `ColorThumb`.

Dependencies: `form`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-color-area aria-label="Choose colour">
  <div data-ui-part="area">
    <input type="range" data-ui-part="x-input" aria-label="First colour channel" name="x-channel">
    <input type="range" data-ui-part="y-input" aria-label="Second colour channel" name="y-channel">
    <span data-ui-part="thumb"></span>
  </div>
</ui-color-area>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | Supported string or colour value; accepted change and end-of-adjustment values use the common colour model. With neither supplied, the source defaults to RGB white (#ffffff). |
| `colorSpace / xChannel / yChannel` | Two distinct channels belonging to the chosen space. If axes are omitted, source chooses the first channel other than an explicit opposite axis, then the first remaining channel: RGB red/green, HSL hue/saturation, HSB hue/saturation by default. Reject contradictory channel/space configuration. |
| `xName / yName / form` | Separate native channel input names and form association. |
| `disabled` | Suppress both semantic input adjustment and pointer changes. |
| `change end / thumb projection` | Continuous change versus terminal adjustment notification; ColorThumb has opaque colour preview and interaction state. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Use a framework-independent colour value model with the audited RGB, HSL and HSB spaces, alpha, supported parsing/serialisation, channel ranges, conversions and localised names. Do not import React state hooks to obtain it. Inputs may accept supported strings or colour values; semantic change requests expose a colour value. Parsing does not claim support for every CSS colour syntax. Unsupported strings/configurations need deterministic rejection.
- Changing two axes preserves the third colour channel and alpha. Geometry clamps pointer positions to channel limits and respects direction.
- Both channel meanings, limits and values remain accessible from the semantic inputs. Thumb focus/dragging belongs to the thumb/session, not a root selected token.
- Use measurable browser geometry under the shared no-theme policy. Dynamic value representation is distinct from decorative styling; record any indispensable mechanics rather than hiding them in a stylesheet.
- A channel/configuration replacement during dragging invalidates the previous geometry/session before accepting new moves.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The gesture owner has idle, dragging and detached states with acceptedColour, activeChannel/axes, measuredBounds and generation. POINTER_START captures the session; MOVE requests two-channel updates; KEY_ADJUST changes the relevant semantic channel; RELEASE emits a terminal event once; CANCEL/LOST_CAPTURE/DISABLE/DISCONNECT release resources. HOST_VALUE or configuration replacement reconciles or invalidates the session by explicit policy.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `color-area.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **COLOR-AREA-001** Exercise every supported colour space with every legal x/y channel pairing; reject duplicate/foreign channels and unsupported colour strings.
- **COLOR-AREA-002** Use real pointer movement to all corners, centre and beyond each boundary; compare both semantic input values with clamped model output.
- **COLOR-AREA-003** Adjust each accessible channel by keyboard and compare with equivalent pointer values; preserve unedited channel and alpha.
- **COLOR-AREA-004** Cross LTR/RTL and measure resize/scroll changes during a drag under the compiled direction/geometry rules.
- **COLOR-AREA-005** Test disabled at start and during drag, pointer cancellation/lost capture and disconnect; no old session continues.
- **COLOR-AREA-006** Reject controlled intermediate values, accept later values and replace colour/space during dragging; stale geometry or events cannot win.
- **COLOR-AREA-007** Observe continuous changes and one end notification; test cancellation separately from completion.
- **COLOR-AREA-008** Submit xName/yName through real FormData, including external form, disabled exclusion and reset.
- **COLOR-AREA-009** Verify ColorThumb focus/drag projections and opaque preview data without inventing root selected state or theme dependencies.
- **COLOR-AREA-010** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **COLOR-AREA-011** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **COLOR-AREA-012** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **COLOR-AREA-013** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **COLOR-AREA-014** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **COLOR-AREA-015** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`ColorArea`, `ColorAreaProps`, `ColorAreaRenderProps`, `ColorThumb`, `ColorThumbProps`, `ColorThumbRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [ColorArea.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorArea.tsx).
- [ColorThumb.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorThumb.tsx).
- [types.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/types.ts).
- [Color.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/Color.ts).
- [useColorArea.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/color/useColorArea.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
