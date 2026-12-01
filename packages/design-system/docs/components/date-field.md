# DateField

`ui-date-field` is a segmented date editor. Each date part (month, day, year, and the time parts the granularity allows) is its own text input with spin-button semantics. You type digits, step with the arrow and page keys, and clear with Backspace. The field commits one value, and a hidden input submits it with the form.

The contract is `docs/implementation/contracts/date-field.md`. Its Phase B worker matrix revision lists every test case by requirement.

## Set `lang` on every field

The browser test harness document is `en-GB`, and the field reads its locale from the nearest `lang`. An en-GB locale renders two-digit months and day-first order. A field without an explicit `lang` therefore follows whatever page it sits in. Set `lang` on each field, or pass the `locale` option, whenever the order and the digits matter. The test fixtures in this repository set `lang="en-US"` on every field for this reason.

## Markup

The light-DOM parts are:

```html
<form id="start-form">
  <ui-date-field id="start" lang="en-US" default-value="2026-03-14" granularity="minute">
    <span id="start-label" data-ui-part="label">Start date</span>
    <span id="start-desc" data-ui-part="description">The day the contract starts.</span>
    <div data-ui-part="input" role="group" aria-labelledby="start-label"></div>
    <span id="start-summary" data-ui-part="value-summary" hidden></span>
    <input type="hidden" data-ui-part="value" name="start-date">
    <span data-ui-part="error" hidden></span>
  </ui-date-field>
</form>
```

- `input` (exactly one, required): the container for the segments. The host renders the segments into it, or the renderer does (see below).
- `value` (exactly one, required): the hidden input that the form submits. The field owns its value and its `disabled` state. Set `name` and `form` on it.
- `label`, `description`, `error` and `value-summary` are optional. The form family writes the error text and the description reference. The field writes the summary text.
- A field without its `input` or `value` part reports an error and stays `data-ui-ready="false"`.

## The host-rendered view protocol

The field does not create its segments unless you ask it to. By default the host renders them from a view descriptor. The protocol has three steps.

1. The field dispatches `ui-view-change` with `{ view, revision, reason }`. It does this once when it attaches, and again only when the rendered structure changes: the locale, calendar, hour cycle, granularity, time-zone display, or the set of segments.
2. The host renders the structure into the `input` container. Each segment is an `<input type="text">` with `data-ui-part="segment"` and `data-ui-key` set to the segment's key. Literals and the zone text are plain elements. Keys are stable (`month`, `day`, `year`, `hour`, `minute`, `second`, `dayPeriod`, `era`, `literal-<n>`, `timeZoneName`), so reuse the element for each key to keep focus where it is.
3. The host calls `refresh({ viewRevision: revision })` to acknowledge the revision. Acknowledgement is what allows a pending focus move to apply.

```js
const field = document.getElementById('start');
field.addEventListener('ui-view-change', ({ detail: { view, revision } }) => {
  const container = field.querySelector('[data-ui-part="input"]');
  // reconcile container children by data-ui-key, keeping existing nodes (see the spec's HOST)
  field.refresh({ viewRevision: revision });
});
```

Set `value`, `placeholder`, ARIA attributes and disabled state after the view is rendered. The field writes them on every change, so the host does not re-render to show a typed digit. Typing never waits for an acknowledgement.

### The opt-in renderer

For an HTML-only page, set `generate-parts` (or the `generateParts` option) and the field renders the structure itself. It is off by default. When it is on, the field owns the child nodes of the `input` container, and reuses nodes by key across revisions. Nothing outside the container is touched. Use the renderer when you do not need custom markup; use the host protocol when you do.

## Value channel and form encoding

- The committed value is `value` (a `DateValue` object or an ISO string), or `null`. It is controlled when you pass the `value` option, and uncontrolled otherwise. `defaultValue` is the initial value and the reset baseline.
- A user edit raises `ui-input-request` (cancelable) for the segment change, then `ui-value-request` (cancelable) when the committed value would change. An uncontrolled field then commits and raises `ui-value-change`. A controlled field waits for you to set `value`. If you do not, the display returns to the committed value.
- A cancelled request leaves the field as it was. In a controlled field the display always returns to `value` unless you set a new one inside the handler.
- The hidden input submits `value.toString()`. A date submits `2026-03-14`, a local date-time submits `2026-03-14T09:30:00`, and a zoned value keeps its offset and zone: `2026-03-14T09:30:00+00:00[Europe/London]`. An empty value submits `''`.
- A disabled field submits nothing. A readonly field submits its value.
- While a segment is partial, the committed value stays as it was, following the source (`useDateFieldState`). The field commits `null` only when every segment is cleared. A complete but impossible day, such as 30 February, is constrained to the nearest real day on blur.

## Validity and submission

- With `required`, a field with no committed value shows the message "Please fill out this field." through the form family. It blocks native submission and focuses the first enabled segment. A field with a committed value satisfies `required`, even if a segment is partial.
- With `validation-behavior="aria"`, the field never blocks submission. It sets `aria-required` on the segments and shows messages.
- `minValue`, `maxValue` and `isDateUnavailable` produce messages when a value is out of range or unavailable. The value is committed and invalid, not clamped.
- The `validate` option receives the committed value and returns a message, or `true` or `null` when valid. It is called again when the value or the function changes.

## Keyboard

Arrow up and down step a segment and wrap at its limits. Page keys step by 5 years, 2 months, 7 days, 2 hours, or 15 minutes or seconds. Home and End go to the minimum and maximum. Typing digits fills the segment and moves on when it cannot take another digit. Backspace and Delete remove a digit. Tab and Shift+Tab move between segments. Enter does not submit the form from a segment.

## Composition options

Two options exist for families that build on this field. A plain `<ui-date-field>` never sets them, so its behaviour is unchanged.

- `maxGranularity: 'hour'` starts the segment list at hour, so no era, year, month or day segment is shown. The value description reads as a time, and the value summary text has no date in it. The source's `useDateFieldState` takes the same option (`useTimeFieldState.ts` L95). Only `'hour'` is accepted; any other value throws a `TypeError`. `ui-time-field` sets it.
- `formatValue(value)` writes the hidden input and the form value. Its default is the ISO string, which is what this field submits above. A composing family may pass its own encoding. `ui-time-field` passes the clock time only (`09:05:00`), as the source's `useTimeField` does (`useDateField.ts` L255). Validation reads the accepted value directly when this option is set, because a time-only string cannot be parsed back into a date.

## Migration notes

- The segments are native text inputs with `role="spinbutton"`, not `contenteditable` spans. The source uses spans, so the DOM differs although the behaviour is the same.
- The hidden input submits one value. The source's autofill-only input is not reproduced, so the field does not support browser autofill of the date.
- The English "Please fill out this field." message is supplied by the field. The source leaves it to the browser's own bubble.
- Messages, segment names and placeholders come from a table in `src/behaviours/date-field/strings.ts` for 34 locales, with an English fallback.

## Not yet covered by a case

Some matrix rows have no passing case yet. The contract's Phase B revision lists them, and the status is in `docs/implementation/reports/date-field.json`.
