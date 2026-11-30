# DateField implementation contract

Contract ID: `date-field`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 1 native simple case; 4 full segmented editor.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The segmented editor owns edit buffers, active segment and one accepted typed date value. DateInput and DateSegment are parts of that owner, not independent custom elements. Use a framework-independent date model. CalendarDate, CalendarDateTime and ZonedDateTime have different semantics and cannot be collapsed to JavaScript Date or a timestamp.

Owned public parts: `DateField`, `DateInput`, `DateSegment`.

Dependencies: `form`, `text-field`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-date-field>
  <span id="start-date-label" data-ui-part="label">Start date</span>
  <div data-ui-part="input" aria-labelledby="start-date-label">
    <!-- Host renders the current view’s keyed segment parts here. -->
  </div>
  <input type="hidden" data-ui-part="value" name="start-date">
  <span data-ui-part="error" hidden></span>
</ui-date-field>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | DateValue or null; preserve the source value kind in proposed/accepted values. Null is empty, not a chosen placeholder. |
| `minValue / maxValue / isDateUnavailable` | Typed bounds and date availability. Synchronous availability is not an async loading channel. |
| `placeholderValue` | Supplies editing structure and defaults, never a committed selected value. |
| `granularity` | day, hour, minute or second as valid for the value kind. Reject a granularity unavailable in a supplied value. |
| `hourCycle / hideTimeZone / shouldForceLeadingZeros` | 12/24-hour display policy, time-zone label visibility and padding. Hiding the label does not remove the underlying zone. |
| `locale / createCalendar` | Calendar-aware segment ordering, labels, numbering and arithmetic; expose only the supported source/configuration surface. |
| `name / form and common field validation` | Submit a defined date/time string preserving the value kind; validation and reset use the shared field protocol. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Publish a read-only view descriptor with revision, locale, calendar identifier, applicable time zone and ordered segments. Each segment has a stable key, type, text, editable/placeholder flags, numeric value and min/max where applicable. Emit ui-view-change with {view, revision, reason}. A plain-JavaScript host renders the matching parts and calls refresh({viewRevision}); stale acknowledgements are ignored. No-argument refresh does not acknowledge a pending render. Do not focus a newly described segment until its revision is acknowledged. Ordinary controllers never create or replace host children.
- Editable numeric/time segments expose spinbutton semantics where the pattern requires them; literal separators are not editable or focusable.
- Use the current calendar system for arithmetic. Month lengths, leap years and daylight-saving transitions belong to the date model.
- Clearing or partially editing a segment cannot leave an old complete date submitted as though it still described the editor.
- Project field invalid/readonly/disabled and segment metadata on their own subjects. Placeholder is segment metadata, not activity=loading.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The editor has ready, editing and detached modes with acceptedValue, incompleteDate, activeSegmentKey and value/view revisions. SEGMENT_INPUT, INCREMENT/DECREMENT, CLEAR_SEGMENT and MOVE_FOCUS act on the current editable segment. Complete candidates request the value through the shared protocol; incomplete candidates follow the explicit null/invalid policy. HOST_VALUE invalidates obsolete edits. The view owner separately tracks ready/awaitingRender and acknowledges only the current revision.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `date-field.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **DATE-FIELD-001** Render a complete date and an empty placeholder using the plain-JavaScript descriptor listener and matching refresh({viewRevision}); no React or stylesheet is needed.
- **DATE-FIELD-002** Exercise date-only, local date-time and zoned date-time values, verifying value type and exact form serialisation remain distinct.
- **DATE-FIELD-003** Enter digits, advance segments, increment/decrement, clear and move backwards/forwards. Literal separators are skipped and incomplete edits cannot submit an old complete value.
- **DATE-FIELD-004** Test day/hour/minute/second granularities where valid, invalid granularity rejection, leading zeros and 12/24-hour display.
- **DATE-FIELD-005** Test leap day, month ends, min/max and unavailable dates, plus at least one non-Gregorian calendar and one non-Latin numbering locale.
- **DATE-FIELD-006** Exercise daylight-saving gap/fold or other time-zone boundary under the chosen date model; hiding the zone label must not alter the accepted zone/instant.
- **DATE-FIELD-007** Change locale, calendar, hour cycle or accepted host value during editing. Descriptors, labels, segments and submitted values reconcile without applying obsolete buffer/view revisions.
- **DATE-FIELD-008** Delay an old host render, publish a new descriptor, then acknowledge the old revision. Old segment IDs must never receive focus; acknowledge the new revision and verify focus recovery.
- **DATE-FIELD-009** Test native/aria validation, required empty value, read-only/disabled segments, associated form reset and controlled reset rejection.
- **DATE-FIELD-010** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **DATE-FIELD-011** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **DATE-FIELD-012** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **DATE-FIELD-013** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **DATE-FIELD-014** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **DATE-FIELD-015** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`DateField`, `DateFieldProps`, `DateFieldRenderProps`, `DateInput`, `DateInputProps`, `DateSegment`, `DateSegmentProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [DateField.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DateField.tsx).
- [useDateFieldState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/datepicker/useDateFieldState.ts).
- [useDateSegment.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/datepicker/useDateSegment.ts).
- [types.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/datepicker/types.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
