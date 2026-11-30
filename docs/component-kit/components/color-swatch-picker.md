# ColorSwatchPicker implementation contract

Contract ID: `color-swatch-picker`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 4 listbox composition.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

Reuse the ListBox selection/navigation capability with a colour-to-key adapter. The picker owns one accepted colour; items display ColorSwatch data and expose listbox item semantics. Do not expose the entire generic ListBox option surface merely because the implementation reuses it.

Owned public parts: `ColorSwatchPicker`, `ColorSwatchPickerItem`.

Dependencies: `listbox`, `color-swatch`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-color-swatch-picker aria-label="Brand colour">
  <div data-ui-part="item" data-ui-value="#336699ff" data-color="#336699" aria-label="Blue"></div>
  <div data-ui-part="item" data-ui-value="#cc8844ff" data-color="#cc8844" aria-label="Orange"></div>
</ui-color-swatch-picker>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | Supported colour values; semantic changes return Color. |
| `layout` | grid by default or stack. Keyboard movement must reflect the realised item arrangement and declared layout. |
| `item color / disabled` | Each item has a required colour and optional disabled condition. |
| `selection policy` | Single selection; empty deselection is disallowed as in the audited composition. Define initial no-match and removed-item handling separately. |
| `identity policy` | Keel policy: normalise to hexa including alpha and reject duplicate normalised colours before attachment/update. Do not silently collapse separately labelled items. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Use a framework-independent colour value model with the audited RGB, HSL and HSB spaces, alpha, supported parsing/serialisation, channel ranges, conversions and localised names. Do not import React state hooks to obtain it. Inputs may accept supported strings or colour values; semantic change requests expose a colour value. Parsing does not claim support for every CSS colour syntax. Unsupported strings/configurations need deterministic rejection.
- Project selected on the collection item and use role option/listbox semantics inherited from the frozen collection contract.
- Normalised hexa is identity in this source family; #fff and #ffffff do not become independent selectable values.
- Changing accepted colour updates selected metadata without moving keyboard focus unless the focus policy explicitly requires recovery.
- Colour names must distinguish items for nonvisual use; visual similarity is not an accessible label.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The collection owner uses ready/detached modes with acceptedColour, normalisedKey and activeKey. NAVIGATE changes focus; SELECT_COLOUR requests a value after availability and nonempty-selection guards; HOST_VALUE reconciles selection without stealing focus. ITEMS_CHANGED validates unique identities and applies the frozen missing-value/focus policy.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `color-swatch-picker.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **COLOR-SWATCH-PICKER-001** Exercise grid and stack layouts with keyboard, pointer and type-ahead where inherited; skip disabled items as the selected ListBox policy requires.
- **COLOR-SWATCH-PICKER-002** Select one colour and attempt to deselect it; nonempty selection follows the audited single-selection contract.
- **COLOR-SWATCH-PICKER-003** Provide equivalent strings in different formats and alpha values; reject duplicate normalised identities while keeping different alpha distinct.
- **COLOR-SWATCH-PICKER-004** Change controlled value externally while another item is focused; selection changes without arbitrary focus movement.
- **COLOR-SWATCH-PICKER-005** Remove selected/active swatches, supply an unavailable/no-match value and insert new items; assert the explicit recovery policy.
- **COLOR-SWATCH-PICKER-006** Verify labels for similar colours, option selected semantics and decorative swatch treatment.
- **COLOR-SWATCH-PICKER-007** Reject controlled selection and reconnect/reorder items; stale registrations cannot select a replacement item.
- **COLOR-SWATCH-PICKER-008** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **COLOR-SWATCH-PICKER-009** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **COLOR-SWATCH-PICKER-010** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **COLOR-SWATCH-PICKER-011** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **COLOR-SWATCH-PICKER-012** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **COLOR-SWATCH-PICKER-013** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`ColorSwatchPicker`, `ColorSwatchPickerProps`, `ColorSwatchPickerItem`, `ColorSwatchPickerItemProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [ColorSwatchPicker.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorSwatchPicker.tsx).
- [ColorSwatch.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorSwatch.tsx).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
