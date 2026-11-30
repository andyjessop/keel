# Calendar

A calendar shows one or more months (or weeks, or days) as a grid of dates and lets the user move focus and choose a date. Keel's calendar is a light-DOM component built on native `<table>`, `<button>` and `<select>` elements and the date model in `@internationalized/date`. It supports single and multiple selection, minimum and maximum dates, unavailable dates, read-only and disabled states, month and year pickers, other calendar systems and time zones, and right-to-left layouts.

The contract this page summarises is `packages/design-system/docs/implementation/contracts/calendar.md` (revision 1).

## What you write and what Keel writes

The grid changes whenever the month, locale or calendar system changes, so something has to create its rows and cells. Keel splits the work like this:

- **You (or the opt-in renderer) render structure only**: the rows, the cells and the date buttons, and the options of the month and year selects. Keel hands you a read-only description of what to render, called the **view descriptor**.
- **Keel writes everything else**: `role="grid"`, accessible names, `aria-selected`, `aria-disabled`, the single tab stop (`tabindex`), the `disabled` attribute of disabled dates, state tokens, the heading text, the previous and next buttons' `disabled`, and DOM focus inside the grid. It never creates, moves or replaces a node you rendered.

Every attribute has one writer, so a state change such as selecting a date or moving focus needs no rendering from you.

## Three ways to use it

### 1. `<ui-calendar>` with the opt-in generated parts (no rendering code)

```html
<ui-calendar aria-label="Appointment date" default-value="2026-03-11" generate-parts>
  <button type="button" data-ui-part="previous">Previous</button>
  <h2 data-ui-part="heading"></h2>
  <button type="button" data-ui-part="next">Next</button>
  <select data-ui-part="month-picker"></select>
  <select data-ui-part="year-picker"></select>
  <table data-ui-part="grid">
    <thead data-ui-part="grid-header"></thead>
    <tbody data-ui-part="grid-body"></tbody>
  </table>
  <p data-ui-part="error" hidden>Choose a weekday.</p>
  <div data-ui-part="status"></div>
</ui-calendar>
<script type="module">
  import '@keel/design-system/elements/calendar';
</script>
```

`generate-parts` (option `generateParts`) turns on a separate renderer. It owns **all children** of the `grid-header`, `grid-body`, `month-picker` and `year-picker` parts and nothing else, creates nothing outside them, reuses rows whose key and content are unchanged, and removes what it created when the calendar goes away. Those four parts must be empty in your markup: anything inside them is replaced at the first render and is not restored. The option cannot change after attachment.

### 2. `<ui-calendar>` with your own rendering

Leave `generate-parts` off and render the descriptor yourself. This is the function the browser suite uses unchanged:

```js
import '@keel/design-system/elements/calendar';

const calendar = document.querySelector('ui-calendar');

function weekday(day) {
  const th = document.createElement('th');
  th.setAttribute('data-ui-part', 'header-cell');
  th.setAttribute('abbr', day.long);
  th.textContent = day.text;
  return th;
}

function dateCell(cell) {
  const td = document.createElement('td');
  td.setAttribute('data-ui-part', 'cell');
  td.setAttribute('data-ui-key', cell.key);
  const button = document.createElement('button');
  button.type = 'button';
  button.tabIndex = -1;               // Keel assigns the single tab stop once your render is acknowledged
  button.setAttribute('data-ui-part', 'date');
  button.textContent = cell.text;
  td.append(button);
  return td;
}

function renderPicker(select, picker) {
  if (!select || !picker) return;
  select.replaceChildren(...picker.items.map((item) => {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.text;
    return option;
  }));
}

function render(root, view) {
  const grids = root.querySelectorAll('[data-ui-part="grid"]');
  view.grids.forEach((grid, index) => {
    const table = grids[index];
    if (!table) return;
    const row = document.createElement('tr');
    row.append(...grid.weekdays.map(weekday));
    table.querySelector('[data-ui-part="grid-header"]')?.replaceChildren(row);
    table.querySelector('[data-ui-part="grid-body"]')?.replaceChildren(
      ...grid.weeks.map((week) => {
        const tr = document.createElement('tr');
        tr.setAttribute('data-ui-key', week.key);
        tr.append(...week.cells.map((cell) => (cell ? dateCell(cell) : document.createElement('td'))));
        return tr;
      }),
    );
  });
  renderPicker(root.querySelector('[data-ui-part="month-picker"]'), view.monthPicker);
  renderPicker(root.querySelector('[data-ui-part="year-picker"]'), view.yearPicker);
}

calendar.addEventListener('ui-view-change', (event) => {
  render(calendar, event.detail.view);
  calendar.refresh({ viewRevision: event.detail.revision });   // acknowledge after the DOM is rendered
});
if (calendar.view) {                                            // a listener added late pulls the current descriptor
  render(calendar, calendar.view.view);
  calendar.refresh({ viewRevision: calendar.view.revision });
}
```

The protocol, in order:

1. Keel issues a **revision** and dispatches `ui-view-change` with `{view, revision, reason}`. The first one arrives one task after attachment; `calendar.view` returns the current descriptor at any time.
2. You render it, then call `calendar.refresh({viewRevision: revision})`.
3. Only the **current** revision is acknowledged. An older, newer or unknown number is ignored; a repeat does nothing; a non-positive or non-integer number throws `TypeError`. `refresh()` with no argument re-reads ordinary DOM changes but never acknowledges.
4. Until the acknowledgement Keel projects nothing onto cells, takes no tab stop and moves no focus into the grid. It never focuses a cell it has not seen in an acknowledged render.
5. A new revision is issued only when the rendered **structure** changes (which cells exist, their keys and text, weekday headers, picker options, locale, calendar system). Selecting, moving focus, availability, today, invalid and the previous and next availability are projected by Keel without a new revision.

Give the date buttons `tabindex="-1"` yourself; until Keel takes the tab stop a native button would otherwise be tabbable.

If your render has a missing or duplicate `data-ui-key`, a cell without exactly one `date` part, or a `date` part that is not a `<button>`, `refresh({viewRevision})` throws (`CollectionError` or `TypeError`) and nothing is projected; correct the render and acknowledge again.

### 3. `attachCalendar`: plain JavaScript

```js
import { attachCalendar } from '@keel/design-system/behaviours/calendar';

const handle = attachCalendar(document.getElementById('cal'), {
  defaultValue: '2026-03-11',
  isDateUnavailable: (date) => date.toDate('UTC').getUTCDay() === 0,
  onValueRequest({ value, reason }) { return confirmDate(value); },    // return false to refuse an uncontrolled commit
  onViewChange({ view, revision }) {
    render(document.getElementById('cal'), view);
    handle.refresh({ viewRevision: revision });
  },
});

handle.update({ ...next });   // a complete snapshot; omitted options revert to their defaults
handle.focus();               // focus the focused date once it is rendered
handle.destroy();             // idempotent; required when you remove the root yourself
```

`attachCalendar` needs a connected root with at least one `grid` part. The first `onViewChange` is also delivered one task after attachment, so `handle` is assigned by then.

## Parts

| `data-ui-part` | Element | Count | Notes |
| --- | --- | --- | --- |
| `grid` | `<table>` | one or more | One per visible month; the *i*-th grid renders `view.grids[i]`. Keel writes `role="grid"` and the grid's name. |
| `grid-header`, `grid-body` | `<thead>`, `<tbody>` | zero or one per grid | Where you render weekday cells and rows. Keel writes `aria-hidden="true"` on the header. |
| `cell` | `<td>` | one per date | Needs a unique `data-ui-key` equal to the descriptor's cell key. Keel writes its state tokens and `aria-selected`, `aria-disabled`, `aria-invalid`. |
| `date` | `<button type="button">` | one per cell | The interactive surface. |
| `heading` | any heading | zero or more | Keel writes the text. With several grids heading *i* shows grid *i*'s month; a single heading shows the range title. |
| `previous`, `next` | `<button>` | zero or one each | The Button controller is attached to them. Keel writes `disabled` and, when you gave them no name, a localised `aria-label`. |
| `month-picker`, `year-picker` | `<select>` | zero or one each | You render the `<option>`s; Keel writes `value` and `disabled`, and a default name when there is none. |
| `status` | any element | zero or one | A persistent, initially empty live region. Keel writes the announcements. |
| `error` | any element | zero or one | Your error text. Keel shows it (removes `hidden`) while the calendar is invalid and the part has text, and links invalid cells to it. |

Parts inside a nested root (`ui-*` or `[data-ui-root]`) belong to that root. A second `previous`, `next`, `status`, `error` or picker part, a part of the wrong element type, or a missing grid is reported (a missing grid just waits).

## Options

| Option | Attribute | Default | Meaning |
| --- | --- | --- | --- |
| `selectionMode` | `selection-mode` | `single` | `single` or `multiple`. Fixed for an attachment. |
| `value`, `defaultValue` | `default-value` (single mode) | none | Controlled (`value !== undefined`) or uncontrolled selection. A date, an ISO string, or `null` (single); an array (multiple). No `value` attribute exists. |
| `focusedValue`, `defaultFocusedValue` | `default-focused-value` | first value, else today | The focused date. `focusedValue: null` is refused. |
| `minValue`, `maxValue` | `min-value`, `max-value` | none | Dates outside are disabled; focus is constrained. |
| `isDateUnavailable` | none | none | `(date: CalendarDate) => boolean`. Unavailable dates stay focusable and cannot be selected. A throw is reported once and the date is unavailable. |
| `disabled`, `readOnly`, `invalid` | `disabled`, `read-only`, `invalid` | `false` | Read-only keeps navigation and focus. |
| `autoFocus` | `auto-focus` | `false` | Focus the focused date once after the first acknowledged render. |
| `visibleDuration` | none | `{months: 1}` | Exactly one of `years`, `months`, `weeks`, `days`. Months and years render one grid per month, so provide that many `grid` parts. |
| `pageBehavior` | `page-behavior` | `visible` | `visible` pages by the whole duration, `single` by one unit. |
| `selectionAlignment` | `selection-alignment` | `center` | Where the focused month sits in the initial window. |
| `firstDayOfWeek` | `first-day-of-week` | the locale's | `sun` to `sat`. |
| `weeksInMonth` | `weeks-in-month` | the calendar's | Fixed row count for a month. |
| `weekdayStyle` | `weekday-style` | `narrow` | Header text: `narrow`, `short` or `long`. |
| `locale`, `timeZone` | `locale`, `time-zone` | nearest `lang`; the value's zone or the browser's | A locale can carry a calendar (`en-US-u-ca-hebrew`). Changes of `lang` on the calendar or inside it are noticed; an ancestor's at the next `refresh()`. |
| `createCalendar` | none | the library's | `(identifier) => Calendar`. |
| `headingFormat`, `monthPickerFormat`, `yearPickerFormat`, `visibleYears` | `visible-years` | `short`, 20 years | Formatting and the year picker window. |
| `generateParts` | `generate-parts` | `false` | The opt-in renderer. Fixed for an attachment. |

An invalid option throws `TypeError` (the element reports it and, on an update, keeps the last accepted snapshot). Switching control mode or selection mode during an attachment is refused.

## Events

All events bubble and are composed. None is dispatched for `update()`.

- **`ui-value-request`** (cancelable): one per eligible selection action, with `{value, iso, date, reason, originalEvent}`. `reason` is `pointer`, `touch`, `pen`, `keyboard` or `virtual`. Cancelling refuses an uncontrolled commit; a controlled host answers with its next `options`.
- **`ui-value-change`**: after an uncontrolled commit that changed the value.
- **`ui-focus-request`** (cancelable): one per user move of the focused date, with `{value, iso, reason, originalEvent}`; `reason` is `keyboard`, `pointer`, `touch`, `pen`, `virtual`, `focus`, `page` or `picker`. A move that would not change the date raises none.
- **`ui-view-change`**: the view descriptor protocol above.

For a press on a date the order is: value request, value change, focus request. The window never moves ahead of an accepted focus change; for a controlled `focusedValue` Keel remembers the window a page move asked for, so controlled and uncontrolled calendars page the same way when you accept the requested date.

## Keyboard

Keys act on date buttons only and are ignored with Control, Meta or Alt (Shift only for Page keys).

| Key | Moves |
| --- | --- |
| Right, Left | next, previous day (reversed in a right-to-left layout) |
| Down, Up | next, previous week (a page for a `days` duration) |
| Page Down, Page Up | one month (one unit of the duration) |
| Shift+Page Down, Shift+Page Up | one year (one month for weeks, a page for days) |
| Home, End | start, end of the month (week for week durations) |
| Enter, Space | select (native button activation; a held Enter acts once) |

## Focus model (what range calendar and the date pickers reuse)

- Exactly one date button is a tab stop: the focused date's, if rendered and enabled, else the first rendered enabled one.
- DOM focus moves only to follow an accepted focus change while focus is inside the grids, for `autoFocus`, for `focus()`, after a press on a date, when a page button you just disabled had focus, and to recover from a lost focus. It never moves to a cell the host has not rendered, and it never steals focus from outside the calendar.
- Disabled dates (outside the bounds, outside the month, or the whole calendar disabled) get the native `disabled` attribute. Unavailable dates keep focus and carry `aria-disabled="true"`.
- A pointer press does not move focus at `mousedown`; the click selects, then focuses.

Dependants import the pure model and strings from `@keel/design-system/behaviours/calendar`: `buildCalendarView`, `alignStart`, `alignCenter`, `alignEnd`, `constrainStart`, `constrainValue`, `previousAvailableDate`, `keyTarget`, `pageTarget`, `followWindow`, `normaliseValue`, the `CALENDAR_STRINGS` table with `stringsFor`, and the view types.

## State for styling

On the root: `data-ui-state` tokens `disabled`, `readonly`, `invalid`, `empty`. On each `cell` (`<td>`): tokens `selected`, `current` (today; the button also gets `aria-current="date"`), `disabled`, `invalid`, plus `data-ui-outside="true"` (outside the month or the visible range) and `data-ui-unavailable="true"`. Use `:hover`, `:active` and `:focus-visible` for pointer and focus states. The calendar writes no inline style and no class.

## Announcements

With a `status` part, Keel writes `role="status"`, `aria-live="polite"` and the text. It announces the visible range after a previous or next press (not while focus is inside the grids) and the selected date after a change; the selection message is cleared after four seconds. Nothing is announced at attach and nothing is ever injected into `body`.

## Differences from React Aria

The date model, alignment, navigation and strings come from the pinned React Aria source. Keel's differences are listed in the contract (SD-1 to SD-21 and the approved proposals): request-and-accept events instead of `onChange`, a native `<button>` for the date, calendar-level `weekdayStyle`, no `pressed` projection, a held Enter acting once, fixed selection mode, no `value` attribute, and announcements through a host status part.

## The selection overlay (for range calendars)

`attachCalendar` can be driven by a caller that owns the selection, which is how `range-calendar` reuses everything above without copying it (calendar contract revision 3, decision D-062). All of this is direct-attachment only, off by default, and invisible unless you opt in.

```js
const handle = attachCalendar(root, {
  externalSelection: true,            // value and defaultValue must be undefined; date presses raise no ui-value-request
  overlay,                            // the selection state, replaced wholesale
  onFocusChange({ value, iso, reason, visibleStart }) {},   // after every accepted focus or window change
});
handle.setOverlay(nextOverlay);       // no epoch bump, no request event
handle.moveFocus('2026-03-14', 'pointer', originalEvent);  // one ordinary ui-focus-request
```

An overlay is plain data (ISO strings are Gregorian, ranges are inclusive and ordered): `highlight` (the dates painted as selected), `committed` (the accepted range, which drives the endpoint label prefix, the selection description and the `empty` token), `anchor`, `invalid`, `invalidRange`, `min` and `max` (narrowing: the tighter of these and `minValue` and `maxValue` applies everywhere the calendar reads a bound), `isDateUnavailable` (replaces the option while set) and `prompt` (`start` or `finish`).

With an overlay the calendar writes `data-ui-range` (`start`, `middle`, `end`, `single`) on selected cells inside the highlight and `aria-description` (the localised range prompt) on the focused selectable date. The descriptor gains `selection` (`anchor`, `highlight`, `committed`) and cells gain `range` and `prompt`; none of them is part of the structural signature, so no revision is issued for a selection change. `externalSelection` is fixed for an attachment, like the control modes.
