# TimeField implementation contract

Contract ID: `time-field`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 1 native simple case; 4 segmented time editor.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

Reuse DateField’s segmented editor and part bindings with a TimeValue model. Time, CalendarDateTime and ZonedDateTime remain distinct values. The time field does not acquire DateField’s isDateUnavailable callback merely because it reuses its machinery.

Owned public parts: `TimeField`.

Dependencies: `date-field`, `form`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-time-field>
  <span id="meeting-time-label" data-ui-part="label">Meeting time</span>
  <div data-ui-part="input" aria-labelledby="meeting-time-label"></div>
  <input type="hidden" data-ui-part="value" name="meeting-time">
  <span data-ui-part="error" hidden></span>
</ui-time-field>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | TimeValue or null; preserve applicable date and time-zone information in callbacks/requests. |
| `granularity` | hour, minute or second; default minute. |
| `minValue / maxValue / placeholderValue` | Time-typed limits and placeholder. Empty editing remains distinct from an accepted time. |
| `hourCycle / hideTimeZone / shouldForceLeadingZeros` | Shared supported segmented display policy. |
| `locale / name / form and field validation` | Locale-aware segments and explicit time serialisation; no isDateUnavailable option. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Publish a read-only view descriptor with revision, locale, calendar identifier, applicable time zone and ordered segments. Each segment has a stable key, type, text, editable/placeholder flags, numeric value and min/max where applicable. Emit ui-view-change with {view, revision, reason}. A plain-JavaScript host renders the matching parts and calls refresh({viewRevision}); stale acknowledgements are ignored. No-argument refresh does not acknowledge a pending render. Do not focus a newly described segment until its revision is acknowledged. Ordinary controllers never create or replace host children.
- A day-period segment is meaningful in a 12-hour display; literal punctuation and displayed zone text do not become numeric editing targets.
- Keep clock-time bounds and the chosen value kind explicit. Do not silently attach today’s date to a plain Time value at the public boundary.
- Reuse field validation, descriptions and native form participation rather than inventing a second time-specific validation protocol.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

Use the shared segmented-editor machines with TimeValue conversion at the boundary. TIME_SEGMENT_INPUT, CHANGE_DAY_PERIOD, NAVIGATE and CLEAR operate over the accepted time and partial buffer. HOST_VALUE and RESET invalidate prior edit revisions. Reuse the view ready/awaitingRender protocol; do not fork it for TimeField.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `time-field.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **TIME-FIELD-001** Exercise hour/minute/second granularities, with minute as the default and invalid configuration reported deterministically.
- **TIME-FIELD-002** Test midnight/noon and 12/24-hour day-period changes, including increments across segment limits.
- **TIME-FIELD-003** Use Time, CalendarDateTime and ZonedDateTime values; verify preservation of source value type, date and zone information.
- **TIME-FIELD-004** Test empty/partial values, deletion, digit entry, min/max limits and required validation.
- **TIME-FIELD-005** Change locale/hour cycle/hideTimeZone while focused. Current descriptors are rendered and acknowledged before focus moves; no stale segment survives.
- **TIME-FIELD-006** Exercise read-only and disabled modes, externally associated form submission, controlled refusal and reset.
- **TIME-FIELD-007** Demonstrate the plain-JavaScript view listener and reject an obsolete view acknowledgement after a newer time/locale update.
- **TIME-FIELD-008** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **TIME-FIELD-009** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **TIME-FIELD-010** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **TIME-FIELD-011** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **TIME-FIELD-012** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **TIME-FIELD-013** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`TimeField`, `TimeFieldProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [DateField.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DateField.tsx).
- [useTimeFieldState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/datepicker/useTimeFieldState.ts).
- [useDateField.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/datepicker/useDateField.ts).
- [types.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/datepicker/types.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
