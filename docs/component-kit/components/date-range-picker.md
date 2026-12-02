# DateRangePicker implementation contract

Contract ID: `date-range-picker`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 4.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

One accepted {start,end} value coordinates two editor buffers and the RangeCalendar. Each endpoint keeps its own segment/focus identity and submitted name. An incomplete range draft cannot masquerade as a complete accepted value.

Owned public parts: `DateRangePicker`.

Dependencies: `date-field`, `range-calendar`, `popover`, `modal`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-date-range-picker>
  <span id="range-label" data-ui-part="label">Travel dates</span>
  <div data-ui-part="start-input" aria-labelledby="range-label"></div>
  <span aria-hidden="true">–</span>
  <div data-ui-part="end-input" aria-labelledby="range-label"></div>
  <button type="button" data-ui-part="trigger" aria-label="Choose travel dates">Choose</button>
  <div data-ui-part="popup" popover="auto"><div role="dialog" aria-label="Choose travel dates"><ui-range-calendar data-ui-part="calendar"></ui-range-calendar></div></div>
  <input type="hidden" data-ui-part="start-value" name="start">
  <input type="hidden" data-ui-part="end-value" name="end">
</ui-date-range-picker>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | Typed range or null. Define partial editing separately from the public complete-range channel. |
| `startName / endName / form` | Separate endpoint submission names. The source root omits the generic name option. |
| `allowsNonContiguousRanges / isDateUnavailable(date, anchorDate)` | Range availability policy shared with the child RangeCalendar. |
| `shouldCloseOnSelect / defaultOpen / show/hide` | Picker selection and native visibility contract as for DatePicker, applied to completed ranges. |
| `formatting / bounds / validation` | Shared applicable date-field options, with whole-range validity. |
| `child RangeCalendar.commitBehavior` | clear/reset/select belongs to the RangeCalendar child, not an inferred root option. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Expose start/end editor identity in descriptors and accessible labels; a generic shared label alone must not make endpoints indistinguishable.
- Use one accepted range owner; editing one endpoint validates the whole range and synchronises the calendar only through accepted snapshots.
- Do not adopt Spectrum maxVisibleMonths/commitBehavior root fields from colliding generated documentation.
- Open and close state remains separate from partial range, invalidity and accepted values. Reuse view revision acknowledgement for both editors and calendar.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The picker coordinator has closed/open/detached modes. Endpoint editor requests produce a complete candidate or an explicit incomplete editing state; the range selection owner tracks resting/choosingEnd. COMPLETE_RANGE requests acceptance and applies close policy. HOST_RANGE/RESET invalidate previous endpoint and calendar drafts. Native close applies the child’s incomplete-range policy once under its current session.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `date-range-picker.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **DATE-RANGE-PICKER-001** Edit both endpoints in either order and select via RangeCalendar; accepted value, segments and start/end form entries agree.
- **DATE-RANGE-PICKER-002** Test empty, partial, reversed, equal-endpoint and rejected ranges, with exact public-value and submission outcomes.
- **DATE-RANGE-PICKER-003** Test noncontiguous ranges true/false and availability which changes with the anchor date.
- **DATE-RANGE-PICKER-004** Exercise each child commitBehavior on mid-selection blur/outside release and close; the picker root does not silently override it.
- **DATE-RANGE-PICKER-005** Test shouldCloseOnSelect policies for incomplete versus complete accepted ranges; focus return never commits a draft by accident.
- **DATE-RANGE-PICKER-006** Replace controlled range/locale while one endpoint is editing or a popup selection is in progress; reject stale editor, view and pointer completions.
- **DATE-RANGE-PICKER-007** Test independent startName/endName, external form association, disabled/read-only/required validation and reset.
- **DATE-RANGE-PICKER-008** Nest the range picker in another overlay, dismiss by every supported cause and verify correct focus restoration and Escape ownership.
- **DATE-RANGE-PICKER-009** Render both endpoint segment descriptors and the range-grid descriptor in plain JavaScript, acknowledging only their current revisions.
- **DATE-RANGE-PICKER-010** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **DATE-RANGE-PICKER-011** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **DATE-RANGE-PICKER-012** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **DATE-RANGE-PICKER-013** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **DATE-RANGE-PICKER-014** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **DATE-RANGE-PICKER-015** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`DateRangePicker`, `DateRangePickerProps`, `DateRangePickerRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [DatePicker.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DatePicker.tsx).
- [useDateRangePickerState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/datepicker/useDateRangePickerState.ts).
- [useDateRangePicker.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/datepicker/useDateRangePicker.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
