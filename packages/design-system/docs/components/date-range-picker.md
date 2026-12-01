# Date range picker

`ui-date-range-picker` lets a user choose a start and an end date. It has two editable date fields, one for each end, a trigger button and a popup that holds a range calendar. The accepted value is one complete range (both ends set) or `null`. Each end submits under its own form name.

The contract, with its decisions and source differences, is `docs/implementation/contracts/date-range-picker.md`. This page is the consumer guide.

## Markup

The picker needs its parts. The calendar part is a `ui-range-calendar` element tag, which this bundle does not register, so it stays inert. Do not register the range calendar element on a page that also uses the picker.

```html
<form>
<ui-date-range-picker id="trip" lang="en-US" generate-parts>
  <span id="trip-label" data-ui-part="label">Travel dates</span>
  <div data-ui-part="group">
    <div data-ui-part="start-field">
      <div data-ui-part="input"></div>
      <input type="hidden" data-ui-part="value" name="start">
    </div>
    <div data-ui-part="end-field">
      <div data-ui-part="input"></div>
      <input type="hidden" data-ui-part="value" name="end">
    </div>
    <button type="button" id="trip-trigger" data-ui-part="trigger">Choose</button>
  </div>
  <span id="trip-desc" data-ui-part="description"></span>
  <div id="trip-popup" data-ui-part="popup" popover="auto">
    <div id="trip-dialog" role="dialog" data-ui-part="dialog">
      <ui-range-calendar data-ui-part="calendar">
        <header>
          <button type="button" data-ui-part="previous">Previous</button>
          <h2 data-ui-part="heading"></h2>
          <button type="button" data-ui-part="next">Next</button>
        </header>
        <table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>
      </ui-range-calendar>
    </div>
  </div>
</ui-date-range-picker>
</form>
```

With `generate-parts`, the fields and the calendar render their own segments and cells. Without it, the host renders each field from its view descriptor (see below).

`name` on each hidden carrier is the form name for that end. Set `form="other-form-id"` on a carrier to submit it through a form elsewhere on the page.

## Value

The value is a complete range or `null`. Set it through the element's `options` (structured values are not attributes):

```js
const picker = document.querySelector("ui-date-range-picker");
picker.options = {
  value: { start: "2026-03-14", end: "2026-03-20" },   // controlled: the host owns the value
  // or defaultValue: { start: "2026-03-14", end: "2026-03-20" } for an uncontrolled picker
};
```

Either order of the two ends is valid input. An end before its start is accepted as given and reported invalid on both fields. A partial range (one end set) is not a value: the accepted value stays `null` until both ends are set, and the set end still submits.

Listen for `ui-value-request` to accept or refuse a proposed range. Call `preventDefault()` to refuse it. In controlled mode the host answers with a new `value` in `options`. `ui-value-change` follows each accepted uncontrolled change.

## Options

| Option | What it does |
| --- | --- |
| `value`, `defaultValue` | The range, `{start, end}` or `null`. Dates are objects or ISO strings. |
| `placeholderValue` | The date the empty fields and the calendar start from. |
| `minValue`, `maxValue` | Earliest and latest selectable dates. |
| `isDateUnavailable(date, anchorDate)` | Availability. `anchorDate` is the start of the range being chosen, or `null` at rest. |
| `allowsNonContiguousRanges` | Whether a range may span unavailable dates. |
| `calendarCommitBehavior` | What the calendar does when a selection is left unfinished (`select`, `clear` or `reset`). Default `select`. |
| `shouldCloseOnSelect` | Close after a complete range. A boolean, or a function read once per selection. Default `true`. |
| `granularity` | `day`, `hour`, `minute` or `second`. A time granularity adds time parts. |
| `disabled`, `readOnly`, `required`, `invalid` | As the date field. Read-only and disabled also disable the trigger. |
| `validate(range)` | Your own validation; its messages show on both ends. |
| `open`, `defaultOpen` | Popup visibility. A controlled `open` is refused by a cancelled `ui-open-request`. |
| `locale`, `timeZone`, `hourCycle`, `firstDayOfWeek`, `pageBehavior` | Formatting and calendar layout. `locale` defaults to the root's `lang`. |

## Events

| Event | Detail | Cancelable |
| --- | --- | --- |
| `ui-value-request` | `{value, iso, reason}`; `value` is the proposed range or `null` (a clear). `reason` is the field's or the calendar's reason. | yes |
| `ui-value-change` | `{value, iso, reason}`, after an accepted uncontrolled change. | no |
| `ui-open-request` | `{value, reason}`; `value` is the requested visibility. | yes |
| `ui-open-change` | `{open}`. | no |
| `ui-view-change` | `{part, view, revision, reason}`; `part` is `start`, `end` or `calendar`. Sent in every parts mode; only a host that renders its own parts (no `generate-parts`) needs it. | no |

## Host-rendered descriptors

Without `generate-parts`, each child sends a `ui-view-change` with its descriptor. Render the descriptor, then acknowledge the revision for that part only:

```js
picker.addEventListener("ui-view-change", (event) => {
  const { part, view, revision } = event.detail;
  renderSegments(part, view);                              // your rendering for part "start" or "end"
  picker.refresh({ viewRevision: revision, part });
});
```

## Methods

`show()` and `hide()` open and close the popup. `focus()` moves focus to the first segment of the start field. `refresh()` with no argument refreshes every part; `refresh({viewRevision, part})` acknowledges one part.

## Behaviour to know

- Typing a date into an end field commits each complete candidate as the date field reports it. A four-digit year therefore makes one value request per digit; the last one carries the final value.
- A completed range closes the popup unless `shouldCloseOnSelect` is `false`.
- Closing the popup with a calendar range still waiting for its time commits it with the placeholder time, once, with reason `close`.
- Escape closes the popup and returns focus to the trigger.
- A form reset proposes the default range again.
