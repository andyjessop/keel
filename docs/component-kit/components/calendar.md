# Calendar implementation contract

Contract ID: `calendar`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 4.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The calendar owns accepted selected dates, calendar focus and visible window as distinct channels. Host-rendered native table/grid parts use a shared calendar value model. It owns the public calendar parts consumed by RangeCalendar and date pickers. Month/year controls update the window/focus contract; they are not separate selected-date owners.

Owned public parts: `Calendar`, `CalendarGrid`, `CalendarGridHeader`, `CalendarGridBody`, `CalendarHeaderCell`, `CalendarCell`, `CalendarHeading`, `CalendarMonthPicker`, `CalendarYearPicker`.

Dependencies: `button`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-calendar aria-label="Choose date">
  <button type="button" data-ui-part="previous">Previous</button>
  <h2 data-ui-part="heading"></h2>
  <button type="button" data-ui-part="next">Next</button>
  <table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>
</ui-calendar>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `selectionMode / value / defaultValue` | single by default with a scalar date/null; multiple uses a readonly date array. Discrete dates are not a continuous range. |
| `focusedValue / defaultFocusedValue` | A separate CalendarDate channel with a focus-change request mapping. Moving focus does not itself commit selection. |
| `minValue / maxValue / isDateUnavailable` | Bounds and selection availability. Unavailable dates may be focusable but cannot be selected; disabled dates are excluded from focus/selection. |
| `visibleDuration / pageBehavior` | Default one month; pageBehavior single or visible, with source default visible. Advance one unit or the whole visible duration accordingly. |
| `selectionAlignment` | start, center or end; audited default center. |
| `firstDayOfWeek / weeksInMonth / createCalendar / locale` | Week layout, supported fixed row count and calendar factory. Specify allowed values and defaults from the exact source mapping. |
| `autoFocus / disabled / readOnly / invalid` | Focus and selection availability. Read-only still permits the navigation contract. |
| `grid offset / weekdayStyle` | DateDuration grid offset; narrow, short or long weekday headings. |
| `heading format / month picker / year picker` | Offset/formatting descriptors, selectable months and years. Year picker visibleYears default 20. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Publish a read-only view descriptor with revision, locale/calendar, visibleStart/visibleEnd, heading text, previous/next availability, weekday headings, grid offsets, row/cell descriptors and focused date key. Cells contain stable date/grid keys, date value, label/text, selected/current/disabled/unavailable/outside-window metadata and canonical semantic relationships. Emit ui-view-change {view, revision, reason}; the plain-JavaScript host renders rows/cells, then calls refresh({viewRevision}). Ignore stale acknowledgements and defer focus references until the current view is acknowledged. Do not create or replace host children in the controller.
- A grid is a native table where applicable. Keep the interactive date surface distinct from its outer table cell and maintain a single intended tab stop across repeated adjacent-month dates.
- Today, focused date and selected dates are independent. Map today to current with the explicit current-date meaning; use selected for accepted selection.
- Outside-month, outside-visible-range, unavailable and selection endpoints use approved family metadata. Do not overload disabled or invalid.
- Date arithmetic follows the selected calendar system and locale direction. Changing display locale must not change the selected date accidentally.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The calendar has ready and detached owner states with selection, focusedDate and visibleRange as context. NAVIGATE_DAY/WEEK/MONTH/YEAR changes focus/window, SELECT requests a scalar or discrete-date set, and HOST_SELECTION/HOST_FOCUS independently replace accepted channels. VIEW_CHANGED enters awaitingRender in the view owner; only a current render acknowledgement permits focus on its cells. Press and pointer owners remain separate small machines.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `calendar.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **CALENDAR-001** Exercise single and multiple selection with empty/nonempty values; multiple mode toggles discrete dates and preserves date equality semantics.
- **CALENDAR-002** Navigate day/week/month/year by keyboard, including Home/End and modifiers from the exact source contract; direction and calendar arithmetic remain correct.
- **CALENDAR-003** Move focus without selection, reject controlled selection and independently reject/replace controlled focusedValue.
- **CALENDAR-004** Test bounds, disabled versus unavailable dates, read-only mode and invalid state; unavailable focus must not enable selection.
- **CALENDAR-005** Render one and multiple visible months with different offsets, pageBehavior single/visible and all selectionAlignment values.
- **CALENDAR-006** Exercise weekday styles, first-day overrides, fixed week counts, adjacent-month dates and duplicated dates across grids; no duplicate tab stop or ID appears.
- **CALENDAR-007** Test today independently from selected/focused dates and verify current-date metadata/semantics.
- **CALENDAR-008** Use CalendarHeading, month picker and year picker, including the default 20-year window and boundaries; these do not create a second selected value.
- **CALENDAR-009** Change locale/calendar while selected, test leap years/month boundaries and a non-Gregorian calendar; committed dates remain intentional.
- **CALENDAR-010** Implement the plain-JavaScript descriptor renderer and acknowledge revisions; deliberately deliver stale renders/acknowledgements and verify valid focus relationships.
- **CALENDAR-011** Remove or disable a currently focused date cell during a visible-window change; the current owner selects a valid focus recovery target.
- **CALENDAR-012** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **CALENDAR-013** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **CALENDAR-014** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **CALENDAR-015** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **CALENDAR-016** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **CALENDAR-017** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`Calendar`, `CalendarProps`, `CalendarRenderProps`, `CalendarGrid`, `CalendarGridProps`, `CalendarGridHeader`, `CalendarGridBody`, `CalendarHeaderCell`, `CalendarCell`, `CalendarCellProps`, `CalendarHeading`, `CalendarMonthPicker`, `CalendarYearPicker`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [Calendar.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Calendar.tsx).
- [useCalendarState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/calendar/useCalendarState.ts).
- [types.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/calendar/types.ts).
- [useCalendar.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendar.ts).
- [useCalendarCell.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarCell.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
