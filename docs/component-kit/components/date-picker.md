# DatePicker implementation contract

Contract ID: `date-picker`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 4.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

One accepted typed date value feeds the editor and calendar. The editor, calendar interaction and native overlay each retain one explicit owner. The picker coordinates those owners; it does not duplicate their value/focus/visibility implementations.

Owned public parts: `DatePicker`.

Dependencies: `date-field`, `calendar`, `popover`, `modal`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-date-picker>
  <span id="date-label" data-ui-part="label">Date</span>
  <div data-ui-part="input" aria-labelledby="date-label"></div>
  <button type="button" data-ui-part="trigger" aria-label="Choose date">Choose</button>
  <div data-ui-part="popup" popover="auto">
    <div role="dialog" aria-label="Choose date" data-ui-part="dialog"><ui-calendar data-ui-part="calendar"></ui-calendar></div>
  </div>
  <input type="hidden" data-ui-part="value" name="date">
  <span data-ui-part="error" hidden></span>
</ui-date-picker>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue and field options` | Reuse DateField value kinds, null handling, formatting, bounds, validation and form contract. |
| `defaultOpen and show/hide` | Use the shared native visibility authority. Source isOpen/onOpenChange must receive an explicit equivalent command/observation mapping; do not pretend a controlled boolean can veto browser dismissal. |
| `shouldCloseOnSelect` | Boolean or callback; source default true. Evaluate against the accepted selection action and current session. |
| `pageBehavior / firstDayOfWeek` | Picker-level calendar coordination options. Other calendar layout options belong to the Calendar child. |
| `initial focus and dismissal` | Reuse the chosen overlay contract, with explicit invoker/focus-return ownership and nested Escape handling. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Opening changes visibility/focus, not the accepted date. Calendar and field updates produce one value request through the picker owner.
- Project open from actual native visibility. Disabled/read-only/invalid/required belong to the picker’s field subject and its appropriate parts.
- Reuse DateField and Calendar view descriptors. Supply complete plain-JavaScript host rendering for both; do not hide rendering behind React.
- The picker root does not inherit every Calendar child option, and source-controlled visibility is a documented adaptation decision rather than an accidentally omitted capability.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The coordinator has closed, open and detached states driven by native overlay observations. OPEN_REQUEST starts native opening; OPEN_OBSERVED enters open; SELECT_DATE requests the single accepted date, then applies shouldCloseOnSelect; CLOSE_OBSERVED reconciles closed and focus return. Editor and calendar owners communicate value requests and accepted snapshots. Each open session/view revision rejects stale selection and focus effects.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `date-picker.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **DATE-PICKER-001** Open an empty and populated picker by pointer/keyboard; selected value remains unchanged and focus enters the correct calendar date.
- **DATE-PICKER-002** Edit the field and choose dates in the popup, including controlled refusal; both surfaces and form value converge on one accepted date.
- **DATE-PICKER-003** Exercise shouldCloseOnSelect true, false and callback outcomes, including host replacement during the callback.
- **DATE-PICKER-004** Close by Escape, outside pointer, imperative hide and native dismissal. Focus restoration depends on cause and current invoker ownership.
- **DATE-PICKER-005** Nest the picker in a dialog; one Escape closes the active picker only. Removed/disconnected invokers do not receive stale focus.
- **DATE-PICKER-006** Test read-only and disabled behaviour across trigger, segments and calendar, plus invalid/required validation.
- **DATE-PICKER-007** Change date, locale or calendar while open, then deliver an obsolete selection/view acknowledgement; no stale draft becomes accepted.
- **DATE-PICKER-008** Submit/reset the composed field with timezone-aware and date-only values, using the actual native hidden/form controls.
- **DATE-PICKER-009** Demonstrate all composed parts in plain JavaScript, with no framework or CSS import and explicit descriptor rendering acknowledgements.
- **DATE-PICKER-010** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **DATE-PICKER-011** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **DATE-PICKER-012** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **DATE-PICKER-013** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **DATE-PICKER-014** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **DATE-PICKER-015** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`DatePicker`, `DatePickerProps`, `DatePickerRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [DatePicker.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DatePicker.tsx).
- [useDatePickerState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/datepicker/useDatePickerState.ts).
- [useDatePicker.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/datepicker/useDatePicker.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
