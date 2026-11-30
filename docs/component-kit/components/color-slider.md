# ColorSlider implementation contract

Contract ID: `color-slider`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 4.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

Reuse Slider’s gesture/focus mechanism and ColorThumb with a single colour-channel adapter. The accepted colour remains the value owner. The selected channel supplies bounds, step/formatting and value interpretation; arbitrary numeric Slider min/max options are not automatically part of ColorSlider.

Owned public parts: `ColorSlider`.

Dependencies: `slider`, `color-area`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-color-slider>
  <label data-ui-part="label" for="hue">Hue</label>
  <output data-ui-part="output"></output>
  <div data-ui-part="track"><input id="hue" type="range" data-ui-part="thumb" name="hue"></div>
</ui-color-slider>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `channel` | Required colour channel, valid for the selected/converted colour space. |
| `colorSpace / value / defaultValue` | Supported space and common colour value channels. The source state requires value or defaultValue; a surrounding provider can supply the value. Do not invent an independent standalone default. |
| `orientation` | horizontal or vertical; direction-sensitive movement follows the shared slider policy. |
| `disabled / name / form` | Availability and the actual channel input’s submitted name/form association. |
| `change end / format` | Continuous and terminal notifications remain distinct. Channel model supplies limits and localised accessible text. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Use a framework-independent colour value model with the audited RGB, HSL and HSB spaces, alpha, supported parsing/serialisation, channel ranges, conversions and localised names. Do not import React state hooks to obtain it. Inputs may accept supported strings or colour values; semantic change requests expose a colour value. Parsing does not claim support for every CSS colour syntax. Unsupported strings/configurations need deterministic rejection.
- Changing one channel preserves all others. Hue, RGB channels, saturation, lightness/brightness and alpha use their own ranges.
- Preserve source channel-specific display-colour data: hue uses a fully saturated/light HSL preview, non-alpha colour channels force opaque alpha, and the alpha channel retains the current colour including its alpha. The generic ColorThumb comment is narrower than this implementation detail; do not erase alpha from the alpha-slider data.
- Shared Label, SliderOutput and SliderTrack parts do not become additional value owners.
- Do not duplicate pointer listeners or keyboard handling from Slider for each colour space.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

Reuse the shared idle/dragging/detached gesture machine with a colour-channel adapter. HOST_CHANNEL or HOST_SPACE invalidates the active channel calculation; an old MOVE cannot apply to a replacement channel. The accepted colour owner requests/accepts values through the common protocol.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `color-slider.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **COLOR-SLIDER-001** Test each RGB channel, hue, supported saturation/lightness/brightness channels and alpha at lower/upper/intermediate values.
- **COLOR-SLIDER-002** Change one channel and verify all others survive conversion and serialisation, including alpha.
- **COLOR-SLIDER-003** Cross orientation and direction for keyboard and real pointer adjustments; accessible value text agrees with formatted output.
- **COLOR-SLIDER-004** Replace channel/space during dragging and then deliver old movement/release events; stale channel calculations cannot commit.
- **COLOR-SLIDER-005** Test controlled refusal, disabled thumb/root and external value replacement; continuous/end event counts remain correct.
- **COLOR-SLIDER-006** Submit named channel values, reset defaults and verify disabled exclusion using real native form controls.
- **COLOR-SLIDER-007** Compare hue, non-alpha and alpha display-colour data separately; in particular, the alpha slider retains model alpha rather than applying an unconditional opaque preview.
- **COLOR-SLIDER-008** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **COLOR-SLIDER-009** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **COLOR-SLIDER-010** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **COLOR-SLIDER-011** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **COLOR-SLIDER-012** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **COLOR-SLIDER-013** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`ColorSlider`, `ColorSliderProps`, `ColorSliderRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [ColorSlider.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorSlider.tsx).
- [useColorSlider.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/color/useColorSlider.ts).
- [useColorSliderState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/useColorSliderState.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
