# TimeField

`ui-time-field` is a segmented time editor. It shows an hour, a minute, a second (if the granularity asks for one) and a day period in 12-hour cycles, each as its own text input. You type digits, step with the arrow and page keys, and clear with Backspace. The field commits one value, and a hidden input submits its clock time with the form.

The editor is date-field's, shown with its date segments hidden. So the keyboard, the buffer, validation and the form group behave as they do in `ui-date-field`. The contract is `docs/implementation/contracts/time-field.md`, which lists every case by requirement.

## Set `lang` on every field

The field reads its locale from the nearest `lang`, or from the `locale` option. The order of the segments and the day period text follow that locale. A field without an explicit `lang` follows whatever page it sits in. The test fixtures in this repository set `lang="en-US"` on every field.

## Markup

```html
<form>
<ui-time-field id="meeting" lang="en-US">
  <span id="meeting-label" data-ui-part="label">Meeting time</span>
  <div data-ui-part="input"></div>
  <input type="hidden" data-ui-part="value" name="meeting-time">
  <span data-ui-part="description" hidden></span>
  <span data-ui-part="error" hidden></span>
</ui-time-field>
</form>
```

The `input` part holds the segments. The `value` part is the hidden carrier. `label`, `description` and `error` are optional and behave as they do for `ui-date-field`.

Without a stylesheet the field still works. Its host view is rendered by your page: listen for `ui-view-change`, render one node per entry in `view.segments` (keyed by `segment.key`), and call `refresh({ viewRevision })` after each render. The field writes the text, ARIA and state onto those nodes itself.

## Options

Set them as a property (`field.options = { ... }`) or as attributes for the scalar ones. Each `options` assignment is a complete snapshot, so an omitted option returns to its default.

- `value` is controlled when you pass it. It can be a `Time`, a `CalendarDateTime`, a `ZonedDateTime`, or the ISO string of one. Pass `null` for an empty controlled field.
- `defaultValue` is the initial value of an uncontrolled field, and the reset baseline.
- `placeholderValue` sets the structure of an empty field. It defaults to midnight.
- `minValue` and `maxValue` are time limits. A committed value outside them is kept but invalid.
- `granularity` is `'hour'`, `'minute'` (the default) or `'second'`. Any other value throws a `TypeError` before the field changes.
- `hourCycle` (12 or 24), `hideTimeZone`, `shouldForceLeadingZeros` and `locale` match the date field.
- `disabled`, `readOnly`, `required`, `invalid`, `validate`, `validationBehavior`, `autoFocus` and `generateParts` match the date field. `validationBehavior` defaults to `native`, as the source's `TimeField` does (`DateField.tsx` L236 to L237).

The field has no `isDateUnavailable` option. The zone comes from the value, so there is no `timeZone` option.

## Value kinds

The field keeps the kind of value you give it. A `Time` in returns a `Time` out. A `CalendarDateTime` keeps its date. A `ZonedDateTime` keeps its zone and offset. The source decides this from the current value, or from the placeholder when there is no value, plus the zone of `defaultValue` (`useTimeFieldState.ts` L61 to L63 and L83 to L85). So an empty field with a date-time placeholder returns a date-time, while an empty field with the default midnight placeholder returns a `Time`.

A plain `Time` has no date. The field attaches today's date to it internally, so the editor can work with it. That date never appears in an event, a view or the form value (`useTimeFieldState.ts` L108 to L120).

## Form value

The hidden input submits the clock time only: `09:05:00`. The zone and the date are dropped, as the source's `useTimeField` does (`useDateField.ts` L255). An empty field submits `''`. A disabled field submits nothing.

## Events

- `ui-input-request` (cancelable) fires for each segment edit, with `{ value, iso, segment, reason }`.
- `ui-value-request` (cancelable) fires when the committed value would change, with `{ value, iso, reason }`. `value` is the value kind described above, and `iso` is its string.
- `ui-value-change` fires after an uncontrolled commit has been accepted. It does not fire for an options update.
- `ui-view-change` fires when the rendered structure changes: the segments, their order, or the locale and hour cycle. It carries the view, its revision and the calendar, which is always `gregory`, whatever the locale.

A controlled field waits for you. If a request is cancelled, or you never set a new `value`, the display returns to the committed value.

## Editing rules

These follow the source (`useDateFieldState.ts`).

- A partial edit does not change the committed value. Clearing one segment of a set value keeps the value (L338 to L339). The field commits `null` only when every segment is cleared (L309 to L315).
- A complete but impossible time is constrained on blur, not while typing (L326 to L336 and L422 to L436).
- Stepping an hour, a minute or a second wraps inside its own range and never carries into the next unit or the date. Minute 59 becomes 00 without changing the hour (`IncompleteDate.cycle`, `cycleValue` in `IncompleteDate.ts` L190 to L225 and L340 to L368). For a zoned value the wrap stays inside the day's absolute hours (`ZonedDateTime.cycle`, `@internationalized/date` `manipulation.mjs` L262 to L300).

## Keyboard

Arrow up and down step a segment and wrap at its limits. Page keys step by 15 minutes or seconds and 2 hours. Home and End go to the minimum and maximum. Typing digits fills the segment and moves on when it cannot take another digit. Backspace and Delete remove a digit. Tab and Shift+Tab move between segments. Enter does not submit the form from a segment.

## Validity and submission

- With `required`, a field with no committed value is invalid, shows "Please fill out this field." through the form family, and blocks native submission.
- `validate` receives the committed value, in the kind described above. It is called only for a committed value, as date-field does (`index.ts` L496).
- A value outside `minValue` or `maxValue` is committed and invalid, not clamped.

## Differences from the source

- An unknown `granularity` throws at runtime. The source relies on TypeScript alone.
- The source's `validationBehavior` type documents `'aria'` as the default (`inputs.d.ts` L33), but the `TimeField` component uses `'native'` (`DateField.tsx` L237). This field follows the component.
- The segments are native text inputs with `role="spinbutton"`, as for `ui-date-field`. The source uses spans, so the DOM differs.
- There is no React API. `className`, `style`, `render`, `slot` and context providers have no equivalent.
