# RangeCalendar implementation contract

Contract ID: `range-calendar`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 4.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

One range owner coordinates prior accepted range, anchor and provisional highlighted range. Calendar supplies shared focus/window/part behaviour. A pointer selection session is separate from the accepted range and cannot commit after replacement or disconnect.

Owned public parts: `RangeCalendar`.

Dependencies: `calendar`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-range-calendar aria-label="Choose date range">
  <button type="button" data-ui-part="previous">Previous</button>
  <h2 data-ui-part="heading"></h2>
  <button type="button" data-ui-part="next">Next</button>
  <table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>
</ui-range-calendar>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | Typed {start,end} range or null. Complete accepted range is distinct from anchor/preview. |
| `commitBehavior` | clear, reset or select; default select. Applies on focus leaving mid-selection and pointer release outside as the audited source defines. |
| `allowsNonContiguousRanges` | Defines whether unavailable dates may occur inside an otherwise valid range. |
| `isDateUnavailable(date, anchorDate)` | Availability may change after the initial boundary; recompute using the current anchor/session. |
| `calendar focus/window and availability options` | Reuse the applicable Calendar options with range value semantics. Do not add Calendar multiple-discrete selection mode. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Publish a read-only view descriptor with revision, locale/calendar, visibleStart/visibleEnd, heading text, previous/next availability, weekday headings, grid offsets, row/cell descriptors and focused date key. Cells contain stable date/grid keys, date value, label/text, selected/current/disabled/unavailable/outside-window metadata and canonical semantic relationships. Emit ui-view-change {view, revision, reason}; the plain-JavaScript host renders rows/cells, then calls refresh({viewRevision}). Ignore stale acknowledgements and defer focus references until the current view is acknowledged. Do not create or replace host children in the controller.
- Include anchor date, highlighted start/end and committed selection endpoint metadata in the view descriptor; they remain separate facts.
- Clear removes the selection, reset restores the previous selection, select proposes the highlighted range at the specified incomplete-interaction boundary.
- Two-click, keyboard and drag selection must converge on the same range rules. Reverse movement uses the chosen inclusive endpoint ordering.
- Do not use loading/working to describe choosing the end of a date range.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The range owner has resting, choosingEnd and detached states. CHOOSE_START captures previous accepted range and a new session; PREVIEW_END updates a provisional range; CHOOSE_END proposes a complete valid range. BLUR/OUTSIDE_RELEASE apply commitBehavior; CANCEL and HOST_VALUE invalidate the prior session. The pointer owner has idle/dragging, and obsolete release/blur events carry a rejected session identity.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `range-calendar.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **RANGE-CALENDAR-001** Select ranges with two clicks, keyboard and drag; compare inclusive forward/reverse/same-day endpoints.
- **RANGE-CALENDAR-002** For each clear/reset/select policy, leave focus and release outside halfway through selection. Assert accepted value, preview and event order.
- **RANGE-CALENDAR-003** Test unavailable interior dates with allowsNonContiguousRanges true/false and anchor-dependent unavailable endpoints.
- **RANGE-CALENDAR-004** Exercise min/max, disabled versus unavailable dates and read-only navigation/selection constraints.
- **RANGE-CALENDAR-005** Reject a controlled complete range, replace the host range during choosingEnd, then deliver old pointer/blur events; no obsolete session may commit.
- **RANGE-CALENDAR-006** Cancel pointer capture or disconnect while dragging; listeners and preview ownership end without a late value notification.
- **RANGE-CALENDAR-007** Render single/multiple visible grids with endpoint metadata and current/focused dates independent of selection.
- **RANGE-CALENDAR-008** Use the shared descriptor renderer; stale render acknowledgement must not restore prior selection endpoints or focus references.
- **RANGE-CALENDAR-009** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **RANGE-CALENDAR-010** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **RANGE-CALENDAR-011** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **RANGE-CALENDAR-012** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **RANGE-CALENDAR-013** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **RANGE-CALENDAR-014** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`RangeCalendar`, `RangeCalendarProps`, `RangeCalendarRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [Calendar.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Calendar.tsx).
- [useRangeCalendarState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/calendar/useRangeCalendarState.ts).
- [useRangeCalendar.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useRangeCalendar.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
