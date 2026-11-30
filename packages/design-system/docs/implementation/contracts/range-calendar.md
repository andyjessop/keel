# RangeCalendar family contract

Status: **DRAFT, revision 1, not frozen.** Drafted by the `range-calendar` worker (attempt `range-calendar-1`) from the brief, the exact source slice, the conventions, the integrated `calendar` family (frozen contract revision 2) and the pinned Adobe source. The orchestrator reviews, amends, hashes and freezes it before any implementation. Anything marked **Proposal**, **Issue** or **Assumed** is not approved until the orchestrator says so; the worker cannot approve its own omissions. No implementation or test code exists for this family yet.

## 0. Decisions needed from the orchestrator

Each item says what the draft assumes, why, and what changes if you decide otherwise. RC-01 shapes everything else and **blocks implementation**: it asks for an additive change to a file this assignment may not edit.

| ID | Decision | Draft assumption (recommended) | If rejected |
| --- | --- | --- | --- |
| RC-01 | **The calendar range surface (blocking).** `range-calendar` must reuse the calendar's parts, view protocol, focus model, pickers, previous/next buttons and announcements without copying them, but the calendar computes every cell flag (`selected`, `invalid`, the label), the minimum and maximum, availability and its announcements from its own accepted `values` array. A range cannot be expressed through that public surface. | The orchestrator adds the **additive** surface in section 12.1 to `behaviours/calendar` (an externally supplied selection overlay, `handle.setOverlay`, `handle.moveFocus`, an accepted-focus callback, three optional descriptor fields and the two cell projections `data-ui-range` and `aria-description`). Everything is absent by default, so the 258 existing calendar cases are unaffected. `range-calendar` then composes `attachCalendar` on the same root and owns only the range machines, the pointer listeners and the range option layer. | The only other route is to export the calendar's internals (`dom.ts` projection and scan functions, the `view` machine, the renderer, the revision high-water mark) and let this family write its own controller glue (about 600 lines modelled on `calendar/index.ts`). That is a fork of the calendar's wiring in all but name and I recommend against it. Without either, the family cannot be built under "do not fork". |
| RC-02 | **Two attachments on one root.** `attachRangeCalendar` calls `attachCalendar(root, …)` first and then `lifetime(root, 'range-calendar')`. | Both lifetimes write `data-ui-root` (the later writer, `range-calendar`, wins) and the range lifetime is destroyed **before** the calendar handle so conditional restore returns `calendar` and then the original value (absence). A root can hold neither a second range attachment nor a plain calendar attachment (`calendar is already attached`). | If `data-ui-root` must name one family, the calendar attachment would have to take a `kind` override (another shared change). |
| RC-03 | **Request reasons.** Range value requests use the calendar's `SelectReason` (`pointer`, `touch`, `pen`, `keyboard`, `virtual`) plus two outside-interaction reasons, `outside-release` and `blur`, raised when a `commitBehavior` policy completes or clears a selection. | Family-defined union (calendar issue CI-6 left this open). No registry change. | A shared `OPEN_REASONS`-style export would need the orchestrator to name the values. |
| RC-04 | **No value attributes.** The range value and default are structured, so conventions section 4 makes them options only. There is no `default-value`, no `value`, no `focused-value` attribute. | HTML-only authors cannot pre-select a range without JavaScript. | Two scalar attributes (`default-start`, `default-end`) would be a new public surface; not proposed. |
| RC-05 | **Touch and pen.** A touch press starts a selection after 200 ms (a quick tap starts it on release), as the source does; the controlled clock drives the delay. Pen behaves like mouse (the source gives pen no press-start branch, which is a defect). The context menu is default-prevented **only while a touch or pen gesture is armed or dragging**. | Calendar SD-11 kept the context menu for the single calendar; here a touch long press fires `contextmenu` and would cancel the drag, so the suppression is scoped to the gesture. | Leaving the context menu alone makes touch drag selection unreliable on Android. |
| RC-06 | **Sessions never get stuck.** The selection session (anchor to end) ends when `disabled` or `readOnly` becomes true through `update`, when the host replaces the committed range, on Escape, on a cancelled gesture that started it, and when a `commitBehavior` trigger finds no date that can be proposed. | Source parity gaps: the source leaves the anchor set after `readOnly` flips and after `select` finds no available date, which strands the user in a preview they cannot finish. | Keep the source behaviour and accept the stranded states (not recommended). |
| RC-07 | **`data-ui-range` only on selected cells.** The projection (already registered, owner `range-calendar`) appears on a `<td>` exactly when its `selected` token is set, so an adjacent-month duplicate of an endpoint and an unavailable date in the interior carry none. | The source's `isSelectionStart` and `isSelectionEnd` are true for any cell with that date, including disabled outside-month duplicates. | Projecting on disabled duplicates would style one date twice. |
| RC-08 | **Selection prompts as `aria-description`.** The source's "click to start selecting range" and "click to finish selecting range" prompts (a hidden element and `aria-describedby`) become `aria-description` on the focused date button, because D-005 forbids injected nodes and D-030 set the precedent. | The calendar writes it from the descriptor cell's `prompt` field (RC-01). | A host-supplied part for the prompt would add a new part name. |
| RC-09 | **Hover while choosing is a focus request.** Moving the pointer onto a selectable date while an anchor exists moves the accepted focused date (source `highlightDate`), so it raises one cancelable `ui-focus-request` (reason `pointer`, `touch` or `pen`) per date entered. | A controlled-focus host sees a request stream while the pointer moves, exactly as it does for arrow keys. The preview follows the **accepted** focus. | A separate hover channel would be a second preview source that the host cannot veto. |

None of this family's behaviour requires a new event name (`ui-value-request`, `ui-value-change`, `ui-focus-request` and `ui-view-change` all exist), a new state token or a new extension attribute (`data-ui-range` is registered), or a change to `src/internal`. RC-01 is the only request for a shared edit. Section 11.4 lists informational issues.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `range-calendar`, RangeCalendar |
| Owned parts | `RangeCalendar` (the calendar's other parts are the calendar family's; this family renders and projects them through the composed calendar attachment) |
| Element tag | `ui-range-calendar` (the only custom element in this family) |
| Contract revision / hash | revision 1 / not hashed (`assignments-range-calendar.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/range-calendar.md`, sha256 `9e685c8283c93ac53c13ce985b8e71e73ec338e5dfa6f769eaa873fffad0bb3d` |
| Repository base commit | `bb42efccfa3be9dfefae8eebae77dc1d56fc7d10` (branch `comp/range-calendar`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1) |
| Source slice | `packages/design-system/docs/implementation/slices/range-calendar.json` (105 records, 1229 distinct member rows; the same slice as `calendar`, of which this family owns `RangeCalendar`, `RangeCalendarProps`, `RangeCalendarRenderProps` and the range members of the state and aria types) |
| Dependencies | `calendar` (integrated; frozen contract `contracts/calendar.md` revision 2; consumer doc `packages/design-system/docs/components/calendar.md`), and through it `button` |
| Capabilities | K05 keyboard navigation (inherited from the calendar attachment), K07 value channels, K09 selection policy, K19 locale, K20 date model, K21 gesture (see 5.6 for what is and is not used), K29 state projection |
| Date library | `@internationalized/date` 3.12.4 through `src/internal/date.ts` (D-007). Values cross the DOM boundary as ISO 8601 strings, always Gregorian, whatever the display calendar |

### Source symbols and links (all at the pinned commit)

Behaviour was read from these files, not inferred from declarations:

- [Calendar.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Calendar.tsx): `RangeCalendar` renders the same group as `Calendar`, provides `RangeCalendarStateContext`, and `CalendarCell` reads `highlightedRange` for `isSelectionStart` and `isSelectionEnd`.
- [useRangeCalendarState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/calendar/useRangeCalendarState.ts): the committed `value`, the `anchorDate`, `highlightedRange = makeRange(anchor, focusedDate)` while choosing, `selectDate` (constrain to the narrowed bounds, step back to an available date, start or complete), `getAvailableRange` and `nextUnavailableDate` (the contiguous-range bounds), `isDateUnavailable(date, anchorDate)`, the effective invalid flag (endpoints only, false while an anchor exists), `selectFocusedDate`, `commitSelection`, `clearSelection`, `focusNearestAvailableDate`, `isSelected`, `isInvalid`, `isDragging`, and `convertValue` (emit in the original calendar, keep the time).
- [useRangeCalendar.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useRangeCalendar.ts): `commitBehavior` and its three mappings, the window `pointerup` listener (ignored for a virtual click, applied only while focus is inside and the target is outside the calendar or not inside a button), the root `blur` rule (`relatedTarget` null or outside), and the non-passive `touchmove` guard while dragging.
- [useCalendarCell.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarCell.ts): press start (boundary drag of an existing range, mouse and touch drag start, the 200 ms touch delay), press up (boundary restart, completion, keyboard auto-advance, virtual select), `shouldCancelOnPointerExit` once an anchor exists, `onPointerEnter` highlight, releasing pointer capture on `pointerdown`, the context-menu suppression, the range prompts, the range selection description on the endpoints, and the invalid-selected rule already adopted by the calendar (D-059).
- [useCalendarGrid.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarGrid.ts): the `Escape` shortcut that clears the anchor and lets the event propagate.
- [utils.ts (react-aria)](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/utils.ts): `useSelectedDateDescription` (empty while an anchor exists; one date when start and end are the same day, else `selectedRangeDescription`).
- Audit sections: "Date model", "Calendar", "RangeCalendar", "DateRangePicker" (for the reuse promise in 12.3).

### Implementation level

| Part or variant | Level (shared-rules section 2) |
| --- | --- |
| `RangeCalendar` (group, grids, cells, previous/next, pickers, heading, status, error) | 4 composite interaction over native `<table>`, `<button>` and `<select>`: the calendar's level, plus one range selection owner and one pointer owner |
| Range selection session (anchor, preview, commit policy) | 4, owned by the `range` machine (6.1) |
| Pointer drag and touch delay | 4, owned by the `pointer` machine (6.2) |

## 2. Public anatomy

### 2.1 What exists

The part vocabulary is the calendar's, unchanged (calendar contract 2.1), so a host can switch a `ui-calendar` to a `ui-range-calendar` by changing the tag and the options. Only the root differs.

| Public part | Representation | Selector | Count |
| --- | --- | --- | --- |
| RangeCalendar | element `ui-range-calendar`, or any connected element for direct attachment | `ui-range-calendar`, `attachRangeCalendar(root)` | one root |
| previous, next | native `<button>` (Button controller attached by the calendar attachment) | `[data-ui-part="previous"]`, `[data-ui-part="next"]` | zero or one each |
| heading | any heading element | `[data-ui-part="heading"]` | zero or more |
| grid, grid-header, grid-body | native `<table>`, `<thead>`, `<tbody>` | `[data-ui-part="grid"]` … | one or more grids |
| header-cell | native `<th>` rendered from `weekdays` | `[data-ui-part="header-cell"]` | host content |
| cell, date | native `<td>` with `data-ui-key`; one native `<button type="button">` inside | `[data-ui-part="cell"]`, `[data-ui-part="date"]` | host-rendered |
| month-picker, year-picker | native `<select>` | `[data-ui-part="month-picker"]`, `[data-ui-part="year-picker"]` | zero or one each |
| status | persistent, initially empty element (D-005) | `[data-ui-part="status"]` | zero or one |
| error | any text container holding the host's error text | `[data-ui-part="error"]` | zero or one |

This family adds **no part**. The structure rules, invalid-input results and missing-part behaviour of calendar contract 2.4 apply to `ui-range-calendar` verbatim because the calendar attachment performs them (a gridless root stays waiting, a non-table grid is reported, a part inside a nested instance root is excluded, and so on). The nested-root exclusion also covers a nested `ui-calendar` or `ui-range-calendar`.

### 2.2 Enhanced markup

```html
<ui-range-calendar aria-label="Trip dates">
  <header>
    <button type="button" data-ui-part="previous">Previous</button>
    <h2 data-ui-part="heading"></h2>
    <button type="button" data-ui-part="next">Next</button>
    <select data-ui-part="month-picker"></select>
    <select data-ui-part="year-picker"></select>
  </header>
  <table data-ui-part="grid">
    <thead data-ui-part="grid-header"></thead>
    <tbody data-ui-part="grid-body"></tbody>
  </table>
  <p data-ui-part="error" hidden>Choose an available range.</p>
  <div data-ui-part="status"></div>
</ui-range-calendar>
```

After the host has rendered the descriptor (2.3) and acknowledged it, the calendar attachment writes the semantics exactly as for a calendar, and a selected cell looks like this (preview and committed ranges use the same attributes):

```html
<td data-ui-part="cell" data-ui-key="2026-03-01:2026-03-10" data-ui-state="selected" data-ui-range="start" aria-selected="true">
  <button type="button" data-ui-part="date" tabindex="-1"
          aria-label="[selected range description], Tuesday, March 10, 2026 selected">10</button>
</td>
<td data-ui-part="cell" data-ui-key="2026-03-01:2026-03-12" data-ui-state="selected" data-ui-range="middle" aria-selected="true">…</td>
<td data-ui-part="cell" data-ui-key="2026-03-01:2026-03-14" data-ui-state="selected" data-ui-range="end" aria-selected="true">…</td>
```

### 2.3 The view descriptor and the render protocol

The view descriptor, the revision rule (structure only, CA-01), the first deferred `ui-view-change` (CA-02), the per-root revision high-water mark (CA-11), the acknowledgement rules and the direct-attachment callbacks are **the calendar's, unchanged** (calendar contract 2.3). `ui-range-calendar` dispatches `ui-view-change` and exposes `refresh({viewRevision})`, `view`, and `focus()` with the same meaning. The host renders with the same function, so a page can share one renderer between the two elements.

This family adds exactly **state** to the descriptor (RC-01); none of it enters the structural signature, so selection, preview and anchor changes never issue a revision:

```ts
export interface RangeSelectionView {                // CalendarView.selection, present only for a range calendar
  readonly anchor: string | null;                    // ISO of the anchor while the end is being chosen
  readonly highlight: CalendarRange | null;          // the range painted as selected: the preview while choosing, else the committed range
  readonly committed: CalendarRange | null;          // the accepted range, ordered start <= end; never changed by a preview
}
// CalendarRange = { readonly start: string; readonly end: string }   (ISO, Gregorian, inclusive)
// CalendarCellView gains `readonly range?: 'start' | 'middle' | 'end' | 'single'` and `readonly prompt?: string`
```

The three facts stay separate: `anchor` and `highlight` describe the draft session, `committed` the accepted value. A refused or replaced request never leaves the draft in `committed`. Per-cell fields keep the calendar meaning (`selected`, `invalid`, `disabled`, `unavailable`, `today`, `focused`) and `range` is present only on a selected cell inside `highlight` (RC-07).

**Plain-JavaScript host rendering example** (the spec uses this unchanged; the render function is the calendar's, only the tag differs):

```js
import '@keel/design-system/elements/range-calendar';

const range = document.querySelector('ui-range-calendar');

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
  button.tabIndex = -1;                       // the calendar attachment assigns the single tab stop after acknowledgement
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

range.addEventListener('ui-view-change', (event) => {
  render(range, event.detail.view);
  range.refresh({ viewRevision: event.detail.revision });    // acknowledge after the DOM is rendered
});
if (range.view) {                                            // a listener added late pulls the current descriptor
  render(range, range.view.view);
  range.refresh({ viewRevision: range.view.revision });
}

// Controlled use: accept a complete range, refuse nothing.
range.options = { value: { start: '2026-03-10', end: '2026-03-14' } };
range.addEventListener('ui-value-request', (event) => {
  range.options = { ...range.options, value: event.detail.iso };   // iso is { start, end } or null
});
```

**Direct attachment** (no custom element):

```js
import { attachRangeCalendar } from '@keel/design-system/behaviours/range-calendar';

const handle = attachRangeCalendar(document.getElementById('trip'), {
  defaultValue: { start: '2026-03-10', end: '2026-03-14' },
  allowsNonContiguousRanges: false,
  isDateUnavailable: (date, anchorDate) => anchorDate !== null && date.compare(anchorDate) < 0,   // end after start only
  commitBehavior: 'reset',
  onValueRequest({ value, reason }) { return confirmRange(value); },   // return false to refuse an uncontrolled commit
  onViewChange({ view, revision }) {
    render(document.getElementById('trip'), view);
    handle.refresh({ viewRevision: revision });
  },
});
handle.update({ ...next });   // a complete snapshot
handle.focus();               // DOM focus on the focused date once it is rendered
handle.destroy();             // idempotent
```

`generateParts` (calendar proposal P-1, approved) is accepted unchanged: with it the calendar's renderer fills the grids and the selection works without host rendering code.

### 2.4 Structure rules and invalid input

Calendar contract 2.4 applies unchanged (see 2.1). The only range-specific structure input is the option set (3.1); invalid option values throw `TypeError` before anything is touched, and an `update` that fails restores the last accepted snapshot (D-038).

## 3. API

### 3.1 Options

Options are camelCase; `update(options)` replaces the complete snapshot (omitted fields revert to defaults). A date-valued option accepts a value object (`CalendarDate`, `CalendarDateTime`, `ZonedDateTime`) **or its ISO string**; a string that does not parse throws `TypeError`. Every option of calendar contract 3.1 that the source `RangeCalendarProps` shares is reused with the calendar's meaning; the options below are the range-specific or range-shaped ones.

```ts
import type { CalendarDate, DateValue } from '@internationalized/date';

export interface RangeInput { start: DateInput; end: DateInput }       // both required; start after end is valid input (it renders ordered)
export interface RangeValue { readonly start: DateValue; readonly end: DateValue }
export type CommitBehavior = 'clear' | 'reset' | 'select';
export type RangeReason = SelectReason | 'outside-release' | 'blur';   // RC-03

export interface RangeValueRequest {                  // detail of ui-value-request
  value: RangeValue | null;                           // the proposed complete range, ordered, each end in its own calendar; null = clear
  iso: { start: string; end: string } | null;
  reason: RangeReason;
  originalEvent?: Event;
}
export interface RangeValueChange {                   // detail of ui-value-change (uncontrolled commits only)
  value: RangeValue | null;
  iso: { start: string; end: string } | null;
  reason: RangeReason;
}

export interface RangeCalendarOptions {
  value?: RangeInput | null;                          // controlled when !== undefined; null is a controlled empty value
  defaultValue?: RangeInput | null;                   // uncontrolled initial range
  commitBehavior?: CommitBehavior;                    // 'select'
  allowsNonContiguousRanges?: boolean;                // false
  isDateUnavailable?: (date: CalendarDate, anchorDate: CalendarDate | null) => boolean;   // display-calendar date; anchor null while resting
  focusedValue?: DateInput;                           // controlled focused date when !== undefined
  defaultFocusedValue?: DateInput | null;            // uncontrolled initial focus; null = not given
  minValue?: DateInput | null;
  maxValue?: DateInput | null;
  disabled?: boolean;                                 // false
  readOnly?: boolean;                                 // false
  invalid?: boolean;                                  // false
  autoFocus?: boolean;                                // false
  visibleDuration?: DateDuration;                     // { months: 1 }; exactly one of years, months, weeks, days (calendar CA-12)
  pageBehavior?: PageBehavior;                        // 'visible'
  selectionAlignment?: 'start' | 'center' | 'end';    // 'center', or 'start' when the value's end is outside the centred window (source rule, 5.8)
  firstDayOfWeek?: DayOfWeekName;
  weeksInMonth?: number;
  weekdayStyle?: 'narrow' | 'short' | 'long';
  createCalendar?: (identifier: CalendarIdentifier) => ICalendar;
  locale?: string;
  timeZone?: string;                                  // default: the value's start zone if zoned, else the browser's
  headingFormat?: HeadingFormat;
  monthPickerFormat?: 'narrow' | 'short' | 'long' | 'numeric' | '2-digit';
  yearPickerFormat?: YearPickerFormat;
  visibleYears?: number;
  generateParts?: boolean;
  // Direct attachment only; the element replaces them with DOM events:
  onValueRequest?: (request: RangeValueRequest) => boolean | void;   // false refuses an uncontrolled commit
  onValueChange?: (change: RangeValueChange) => void;
  onFocusRequest?: (request: FocusRequest) => boolean | void;
  onViewChange?: (change: ViewChange) => void;
}

export interface RangeCalendarHandle extends Controller<RangeCalendarOptions> {
  refresh(argument?: { viewRevision?: number }): void;
  view(): ViewChange | null;                           // the calendar's descriptor including `selection`
  readonly value: RangeValue | null;                   // accepted range, each end in its own calendar
  readonly focusedValue: CalendarDate;                 // accepted focused date, display calendar
  readonly anchorValue: CalendarDate | null;           // the anchor while choosing the end, else null
  readonly highlightedRange: { start: CalendarDate; end: CalendarDate } | null;   // ordered, display calendar
  focus(): void;                                       // as the calendar's
}
export function attachRangeCalendar(root: HTMLElement, options?: RangeCalendarOptions): RangeCalendarHandle;
```

There is no `selectionMode` (a range calendar always selects one range) and no calendar `value` array semantics.

**Element surface.** `ui-range-calendar` exposes `options` (the complete snapshot, excluding the four callbacks), `refresh(argument?)`, `focus()`, and the read-only properties `view`, `value`, `focusedValue`, `anchorValue` and `highlightedRange` (the handle readouts; `null` while not ready).

**Scalar attributes** (each maps to one option field; booleans use presence; an invalid enum or number is "not set"):

| Attribute | Option | Type |
| --- | --- | --- |
| `commit-behavior` | `commitBehavior` | `clear` \| `reset` \| `select` |
| `allows-non-contiguous-ranges` | `allowsNonContiguousRanges` | boolean |
| `default-focused-value` | `defaultFocusedValue` | ISO string |
| `min-value`, `max-value` | `minValue`, `maxValue` | ISO string |
| `page-behavior`, `selection-alignment`, `first-day-of-week`, `weeks-in-month`, `weekday-style`, `visible-years`, `locale`, `time-zone` | as calendar 3.1 | as calendar 3.1 |
| `disabled`, `read-only`, `invalid`, `auto-focus`, `generate-parts` | `disabled`, `readOnly`, `invalid`, `autoFocus`, `generateParts` | boolean |

There is **no** `value`, `default-value` or `focused-value` attribute (RC-04, calendar SD-9). `visibleDuration`, `isDateUnavailable`, `createCalendar`, `headingFormat`, `yearPickerFormat` and the structured values are options only.

**Validation** (all throw `TypeError` from `attachRangeCalendar` or `update`, before anything is touched; the element reports it and stays unready or, on update, restores the last accepted snapshot and throws to the setter, D-038): `value` or `defaultValue` neither `null` nor an object with both `start` and `end` (a missing key, a non-date, an unparsable string); `commitBehavior` outside its set; `allowsNonContiguousRanges` not a boolean; `isDateUnavailable` not a function; and every calendar rule for the shared options (`focusedValue: null`, `minValue` later than `maxValue`, `visibleDuration`, enums, numbers, `locale`, `timeZone`, booleans, callbacks). A range outside `minValue..maxValue`, a range whose start is after its end, and a range with equal ends are **valid input**. Control mode (controlled when `value !== undefined`, likewise `focusedValue`) is fixed per attachment: an `update` that switches either is `rejected` and leaves state unchanged (D-038 propagation).

### 3.2 Handle semantics

- `update(options)` replaces the snapshot, never emits `ui-value-request`, `ui-value-change` or `ui-focus-request`, and may issue a new view revision (reason `options`). It is a **host write**: it increments the epoch of both owners, so a request still in flight loses to it (5.2 rule 3). It never creates a session.
- `refresh()` and `refresh({viewRevision})` are the calendar's, forwarded to the calendar attachment, then the range owner re-observes the display calendar and the visible window.
- `focus()` is the calendar's.
- `destroy()` is idempotent, ends any session without a request, releases every listener, timer and gesture resource, destroys the range lifetime and then the calendar attachment (RC-02), and restores controller-owned attributes that still equal the last write. An old handle can never mutate a later attachment on the same root.
- Readouts return accepted state and never trigger requests. `anchorValue` and `highlightedRange` expose the draft session; they are not a value channel.

### 3.3 Events

All four events already exist in `UI_EVENTS`; no name is added. All bubble and are composed, are dispatched on the root, and are **never** dispatched for `update()`.

1. **`ui-value-request`** (cancelable). One per **completed** range action: a second activation or release (reasons `pointer`, `touch`, `pen`, `keyboard`, `virtual`), or a `commitBehavior` trigger that selects or clears (`outside-release`, `blur`). Detail `RangeValueRequest`. A request is raised even if the host then refuses it, and even when the proposed range equals the accepted one. Starting a selection (the anchor) raises **no** value request. `preventDefault()` refuses an uncontrolled commit; in controlled mode it changes nothing (the host answers with `update`). `commitBehavior: 'reset'` raises none.
2. **`ui-value-change`** (non-cancelable). After an **uncontrolled** commit that changed the accepted range (including a clear). Not after refusals, not for a request that proposes the same range, never in controlled mode.
3. **`ui-focus-request`** (cancelable). The calendar's, with its detail and its reasons. Within this family it is raised by arrow, Home, End and Page keys, previous and next, the pickers, a press on a date, the keyboard auto-advance after the first Enter or Space, and the pointer entering a selectable date while an anchor exists (RC-09).
4. **`ui-view-change`** (non-cancelable). The calendar's, on structural change only.

**Ordering for one user action:** native event, then `ui-value-request` (when the action completes a range), then the synchronous host `update` (queued, applied after the request returns), then for an uncontrolled accepted request the commit followed by `ui-value-change`, then the `ui-focus-request` for the pressed date (source order: select, then focus), then any structural `ui-view-change`. A press that starts a selection raises only the focus request. Reentrant host calls made from a listener are queued on the owning machine and processed after the current step.

### 3.4 Part attributes (host-authored, read by the controller)

As calendar contract 3.4. The range family reads no additional host attribute.

## 4. API mapping

Source rows come from the slice. "Class" uses the contract-compilation vocabulary. Members that exist only to be spread onto a DOM element are grouped into enumerated native attribute groups; every behavioural member has its own row. "Req" lists the requirement IDs whose cases exercise the row. Members inherited from `CalendarState`, `CalendarPropsBase` and the cell hooks are mapped by the calendar contract; the rows below say so and note only what range semantics change.

### 4.1 `RangeCalendar`, `RangeCalendarProps` (RAC), `AriaRangeCalendarProps`, `RangeCalendarProps` (stately)

| Source member | Source behaviour / default | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `value` | controlled `{start, end}` or `null` | behaviour | `value` option (ISO strings or value objects); controlled iff `!== undefined`; no attribute | 001, 005, 011 | implement |
| `defaultValue` | uncontrolled initial range | behaviour | `defaultValue` option; no attribute (RC-04) | 001, 012 | implement |
| `onChange` | called with `{start, end}` after every set, original calendar and time kept (`convertValue`) | behaviour | **request and acceptance**: `ui-value-request` then, uncontrolled only, `ui-value-change` (`onValueRequest`, `onValueChange` for direct attachment); emitted ends keep each original calendar and time | 001, 002, 005, 011 | implement (SD-R1) |
| `focusedValue` | controlled focused date (null means uncontrolled) | behaviour | as calendar 4.1 (`null` rejected) | 011 | implement (calendar CA-06) |
| `defaultFocusedValue` | initial focus; the source's range state also falls back to `value.start` | behaviour | option and attribute; fallback order: this, `value.start`, today (each constrained) | 107 | implement |
| `onFocusChange` | called with the new `CalendarDate` | behaviour | `ui-focus-request` / `onFocusRequest` as calendar 4.1 | 001, 011 | implement (SD-R1) |
| `minValue`, `maxValue` | bounds; dates outside are disabled | behaviour | options and attributes. While an anchor exists the **effective** bounds are narrowed by the contiguous available range (5.3 rule 5) | 004, 003 | implement |
| `isDateUnavailable(date, anchorDate)` | per-date callback with the anchor (`null` while resting) | behaviour | function option; called with display-calendar `CalendarDate`s; the second argument is the current anchor, so availability is **recomputed whenever the anchor changes** (a new overlay, 12.1); a throw is reported once per snapshot and the date is unavailable (calendar SD-14) | 003, 112 | implement |
| `allowsNonContiguousRanges` | with `isDateUnavailable`, whether a range may contain unavailable dates | behaviour | boolean option and attribute; false narrows the bounds while an anchor exists | 003 | implement |
| `commitBehavior` | `clear`, `reset`, `select` on release outside or blur mid-selection; default `select` | behaviour | option and attribute; the triggers and their event order are 5.3 rule 8 and the `range` machine | 002 | implement |
| `isDisabled` | disables the calendar | behaviour | `disabled` option and attribute (calendar 4.1) | 004 | implement |
| `isReadOnly` | immutable value; navigation and focus still work | behaviour | `readOnly` option and attribute; no anchor, no value request; a press only moves focus | 004 | implement |
| `isInvalid` | the current selection is invalid | behaviour | `invalid` option and attribute; effective invalid = option **or** a committed endpoint that is unavailable or outside min/max while no anchor exists (source `isInvalidSelection`) | 004, 108 | implement |
| `validationState` (deprecated), `errorMessage` | deprecated alias; `errorMessage` omitted by RAC | compatibility | not adopted (calendar SD-3) | 108 | compatibility difference |
| `autoFocus` | focus the calendar at mount | behaviour | as calendar 4.1 | 110 | implement |
| `visibleDuration`, `pageBehavior`, `selectionAlignment`, `firstDayOfWeek`, `weeksInMonth`, `createCalendar` | calendar window and week options | behaviour | as calendar 4.1. The source derives `selectionAlignment` from the value (`start` when the value's end falls outside the centred window) and the option overrides it (SD-R6) | 107, 009 | implement |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | root name and relations | native-platform | host attributes; grid label composition as calendar 5.4 | 009 | native equivalent |
| `id` | element id | native-platform | native `id` | 009 | native equivalent |
| `children` (node or render function over `RangeCalendarRenderProps`) | host composition | host-rendering | the host's markup (2.2) and the descriptor render (2.3) | 008, 009 | native equivalent |
| `slot` | slot name for context | framework-integration | none | n/a | framework-only |
| `className`, `style`, `render` | styling and element replacement | appearance / framework-integration | host markup; no class or style written | n/a | appearance deferred / framework-only |
| `GlobalDOMAttributes<HTMLDivElement>` (70 members: `dir`, `lang`, `hidden`, `inert`, `translate`, `suppressHydrationWarning` and the 64 React event-handler props from `onClick` to `onTransitionStartCapture`) | pass-through to the root `<div>` | native-platform / framework-integration | native attributes and `addEventListener` on `ui-range-calendar`; `dir` and `lang` are also the direction and locale sources; the React-only members have no counterpart | 009 | native attribute group (framework-only for the handler props and `suppressHydrationWarning`) |
| `RangeCalendarContext` | provider of props to descendants | framework-integration | none: parts find the root by DOM containment | 013 | framework-only |
| `RangeCalendarRenderProps.isDisabled`, `.isInvalid` | root `data-disabled`, `data-invalid` | behaviour | root `data-ui-state` tokens `disabled`, `invalid` (written by the calendar attachment) | 004, 108 | implement |
| `RangeCalendarRenderProps.state` | the `RangeCalendarState` object | behaviour | the descriptor with `selection`, `view()` and the handle readouts; members map in 4.2 | 008 | implement (as readouts) |
| `AriaRangeCalendarProps` / stately `RangeCalendarProps` shared members (`value`, `defaultValue`, `minValue`, `maxValue`, `isDisabled`, `isReadOnly`, `autoFocus`, `focusedValue`, `defaultFocusedValue`, `isInvalid`, `pageBehavior`, `firstDayOfWeek`, `selectionAlignment`, `weeksInMonth`, `id`, `aria-*`) | the same members as the RAC props, declared again | behaviour / native-platform | the rows above | n/a | same dispositions |

### 4.2 `RangeCalendarState`

| Source member | Source behaviour | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `value` | accepted `{start, end}` or null | behaviour | `handle.value` (each end in its own calendar) | 001 | implement |
| `setValue` | set the range, null clears | behaviour | internal: reached through a completed action or `clear`; a controlled host uses `update` | 001, 002, 011 | compatibility difference (no public setter, as calendar SD-13) |
| `anchorDate` | the anchor while choosing, or null | behaviour | `handle.anchorValue`; `view.selection.anchor` | 001, 007 | implement |
| `setAnchorDate` | set or clear the anchor | behaviour | internal: the `range` machine events `PRESS_START`, `ACTIVATE`, `RESTART`, `CANCEL` and the transitions that end a session | 001, 005, 101 | implement |
| `highlightedRange` | `makeRange(anchor, focusedDate)` while choosing, else the committed range, ordered | behaviour | `handle.highlightedRange`; `view.selection.highlight` | 001, 007 | implement |
| `highlightDate` | while an anchor exists, move the focused date to the hovered date | behaviour | `ui-focus-request` through `moveFocus` (RC-01, RC-09) | 001 | implement |
| `isDragging`, `setDragging` | a drag gesture is in progress | behaviour | the `pointer` machine state `dragging`; no public readout (the source's own docs say it implies no public selector); it gates the touch hover and the `touchmove` guard | 006, 104 | implement (internal) |
| `selectDate(date)` | constrain to the narrowed bounds, step back to an available date; start the selection, or complete it (invalid ranges are impossible by construction) | behaviour | `range` machine `select()` function and the transitions `PRESS_START`, `ACTIVATE`, `CHOOSE_END` (5.3) | 001, 003, 004 | implement |
| `selectFocusedDate` | `selectDate(focused)` unless the focused cell is unavailable | behaviour | the `ACTIVATE` event from Enter or Space on the focused date button | 001, 003 | implement |
| `commitSelection` | `selectDate(focused)`, the `select` policy | behaviour | transition `OUTSIDE_RELEASE`/`BLUR` with policy `select` (5.3 rule 8) | 002 | implement (SD-R5) |
| `clearSelection` | clear the anchor and the value | behaviour | the same transitions with policy `clear` (value request with `value: null`) | 002 | implement |
| `focusNearestAvailableDate(anchor)` | after a keyboard start, move focus to the next day, else the previous, unless invalid | behaviour | effect `advance` after `ACTIVATE` (keyboard reason): `moveFocus` of `anchor + 1`, else `anchor - 1`, using the post-anchor availability | 001, 106 | implement |
| `isSelected(date)` | in `highlightedRange` and neither disabled nor unavailable | behaviour | descriptor cell `selected`; `td` token `selected` and `aria-selected` (written by the calendar from the overlay) | 001, 003, 007 | implement |
| `isInvalid(date)` | outside min/max, or outside the narrowed available range | behaviour | cell `disabled` (the narrowing is part of the effective bounds) | 003, 004 | implement |
| `isValueInvalid`, `validationState` (deprecated) | the effective invalid flag | behaviour | root token `invalid` and the `error` part (4.1 `isInvalid`) | 108 | implement |
| `isDisabled`, `isReadOnly`, `visibleDuration`, `visibleRange`, `minValue`, `maxValue`, `timeZone` | flags and window | behaviour | options and `view.visibleStart`, `view.visibleEnd`, `view.timeZone` as calendar 4.2 | 004, 005 | implement |
| `focusedDate`, `setFocusedDate` | accepted focus; set focus | behaviour | `handle.focusedValue`; user moves are `ui-focus-request` | 011 | implement |
| `focusNextDay`, `focusPreviousDay`, `focusNextRow`, `focusPreviousRow`, `focusNextPage`, `focusPreviousPage`, `focusSectionStart`, `focusSectionEnd`, `focusNextSection`, `focusPreviousSection` | focus and window movement | behaviour | keys and buttons of the calendar attachment (calendar 4.2); while an anchor exists each move changes the preview | 001, 106, 107 | implement |
| `isFocused`, `setFocused`, `isCellFocused` | focus within, cell focus | behaviour | observed from `focusin`/`focusout` by the calendar attachment; native `:focus` | 106 | native equivalent (observation) |
| `isCellDisabled`, `isCellUnavailable` | cell availability | behaviour | descriptor `disabled`/`unavailable`, native `disabled` and `aria-disabled` on the date button | 003, 004 | implement |
| `isPreviousVisibleRangeInvalid`, `isNextVisibleRangeInvalid` | paging availability (uses the **narrowed** bounds while an anchor exists) | behaviour | `view.previous.available`, `view.next.available`, native `disabled` on the buttons | 107 | implement |
| `getDatesInWeek`, `getWeeksInMonth` | week rows | behaviour | `grids[].weeks[].cells` | 007 | implement |

### 4.3 Cell render props and the range hook behaviour

| Source member | Source behaviour | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `CalendarCellRenderProps.isSelectionStart`, `.isSelectionEnd` | the date equals `highlightedRange.start` or `.end` | behaviour | `data-ui-range="start"`, `"end"` (`"single"` for equal ends, `"middle"` for interior selected cells) on the selected `<td>` (RC-07); `cell.range` in the descriptor | 001, 007 | implement (SD-R3) |
| `CalendarCellRenderProps.isSelected`, `.isInvalid`, `.isDisabled`, `.isUnavailable`, `.isToday`, `.isOutsideMonth`, `.isOutsideVisibleRange`, `.isFocused`, `.isFocusVisible`, `.isHovered`, `.isPressed`, `.formattedDate`, `.date` | cell state | behaviour / native-platform | calendar 4.4, with `selected` and `invalid` computed from the highlight and the invalid range | 003, 007, 108 | implement / native equivalent |
| `useCalendarCell` range prompts (`startRangeSelectionPrompt`, `finishRangeSelectionPrompt` via a hidden description) | read on the focused selectable cell | behaviour | `aria-description` on the focused date button (RC-08), localised through the calendar's strings | 103, 111 | implement (SD-R7) |
| `useCalendarCell` endpoint label (`selectedRangeDescription, ` prefix on the committed start and end while no anchor exists) | label | behaviour | the date button's `aria-label` | 009, 111 | implement |
| `useCalendarCell` press start / boundary drag / 200 ms touch delay / `shouldCancelOnPointerExit` | pointer selection | behaviour | `pointer` machine (6.2) and `range` transitions `PRESS_START`, `RESTART` | 001, 104, 105 | implement |
| `useCalendarCell` press up (completion, keyboard auto-advance, virtual) | completion | behaviour | `RELEASE` and `ACTIVATE` events | 001, 106 | implement |
| `useCalendarCell` `onPointerEnter` highlight | hover moves the focused date | behaviour | `pointer` event `ENTER` then `moveFocus` (RC-09) | 001, 105 | implement |
| `useCalendarCell` `onPointerDown` capture release | allow dragging off the pressed element | behaviour | the root `pointerdown` listener releases a captured pointer (`releasePointerCapture`) before any selection logic; `trackPointer` is not used (5.6) | 104, 006 | implement |
| `useCalendarCell` `onContextMenu` | always prevented | behaviour | prevented only while a touch or pen gesture is armed or dragging (RC-05) | 104 | compatibility difference (SD-R4) |
| `useCalendarGrid` `Escape` | clears the anchor, event propagates | behaviour | `range` event `CANCEL` (reason `escape`); the event is not default-prevented and is not stopped | 101 | implement |
| `useRangeCalendar` window `pointerup` (outside) | policy when released outside the body or not on a button, while focus is inside | behaviour | document `pointerup` listener acquired for the life of a gesture or session; event `OUTSIDE_RELEASE` | 002 | implement |
| `useRangeCalendar` root `onBlur` | policy when focus leaves | behaviour | root `focusout` listener; event `BLUR` confirmed in the next task (5.3 rule 8) | 002 | implement |
| `useRangeCalendar` virtual-pointer guard | ignore VoiceOver's zero-sized pointer events | behaviour | `DOWN` carries `virtual`; such a gesture and its release are ignored (assumption A-1) | 104 | implement |
| `useRangeCalendar` non-passive `touchmove` guard while dragging | prevents scroll | behaviour | counted non-passive `touchmove` listener on the document while `dragging` | 105 | implement (simulation evidence only, E-1) |

### 4.4 `RangeValue`

| Source member | Keel surface | Req | Disposition |
| --- | --- | --- | --- |
| `RangeValue.start`, `RangeValue.end` (react-aria, react-stately and RAC copies) | `RangeValue` `{start, end}` of `DateValue`s; ISO `{start, end}` on events; ordered on emission, any order accepted as input | 001, 102 | implement |

### 4.5 Slice records with no Keel member of their own

| Record(s) | Disposition |
| --- | --- |
| `Calendar`, `CalendarCell`, `CalendarGrid`, `CalendarGridBody`, `CalendarGridHeader`, `CalendarHeaderCell`, `CalendarHeading`, `CalendarMonthPicker`, `CalendarYearPicker` and their props, aria and render types, `CalendarState`, `CalendarSelectionMode`, `CalendarStateContext`, `CalendarContext`, `CalendarPropsBase`, `PageBehavior` | owned by `calendar` (its contract section 4) |
| `DateField`, `DateSegment`, `TimeField` and their types | owned by the date and time field families |
| `DateValue`, `MappedDateValue`, `DateFormatter`, `Key`, `KeyboardEvent`, `FocusableElement`, `FocusableOptions`, `FocusableProps`, `HoverEvent`, `HoverEvents`, `ValidationResult`, `ValidationState` | platform and framework types (calendar 4.7) |
| `RenderProps`, `StyleRenderProps`, `DOMRenderProps`, `DOMRenderFunction`, `SlotProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `ContextValue`, `RangeCalendarStateContext` | React rendering plumbing and contexts: framework-only |

### 4.6 Keel additions with no source member

| Surface | Purpose | Req |
| --- | --- | --- |
| `view.selection`, `cell.range`, `cell.prompt` | selection metadata in the descriptor; anchor, highlight and committed range stay separate facts | 007, 008 |
| `handle.anchorValue`, `handle.highlightedRange`, element readouts | observe the draft session | 110 |
| `RangeReason` values `outside-release`, `blur` | name the `commitBehavior` triggers in requests | 002 |
| `data-ui-range` | per-cell range position (registered, owner `range-calendar`) | 007 |

### 4.7 Value channels and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| committed range | `value` (not `undefined`; `null` is a controlled empty range) | `defaultValue`, else empty | `ui-value-request` (a complete range, or `null` for the `clear` policy), then `ui-value-change` (uncontrolled commits only) | the host assigns the next `.options` snapshot; that snapshot is the accepted state; no event | none: the calendar is not a form control and ignores form `reset` | **none**: not applicable (calendar CA-07). No `name`, no hidden input, no `ElementInternals` value; the date range picker owns submission |
| focused date | `focusedValue` (not `undefined`) | `defaultFocusedValue`, else `value.start`, else today (each constrained) | `ui-focus-request` | the host assigns the next snapshot | none | none |
| anchor and preview (the draft) | **not a channel**: never controlled, never emitted, never submitted | none (a session starts only from a user action) | none (the request is raised only for the complete range) | the preview follows the **accepted** focused date | a new `update` of the value ends it | none |
| visible window | **not a channel**: follows the accepted focused date and the page intent (calendar CA-14) | `selectionAlignment` | none | follows accepted focus | none | none |

The committed range and the focused date are independent in every combination of controlled and uncontrolled. Focus never commits a range; a preview never reaches `committed`. A refused, ignored or late-accepted controlled request always ends the session, so the draft is never authoritative (RANGE-CALENDAR-005, 011). Edit buffers: none.

## 5. DOM ownership and semantics

### 5.1 Ownership table

"Restore" means conditional restore through `life.attr` / `life.style`: the original value (or absence) returns on destroy only if the current value still equals the controller's last write; a later host write survives. Writes in the table are made by the **calendar attachment** (code reused through RC-01) on behalf of this family; this family's own lifetime writes only `data-ui-root`.

| Element / part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| root (`ui-range-calendar` or the direct root) | tag, `id`, `class`, `lang`, `dir`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, children | `data-ui-root` (`range-calendar`, over the calendar's `calendar`, RC-02); `data-ui-state` tokens `disabled`, `readonly`, `invalid`, `empty` (`empty`: no committed range, whatever the preview); `role="application"` only if the host wrote no `role`; element: `data-ui-ready` | none | restore on destroy, range lifetime first |
| `grid` (`<table>`) | `id`, `class`, extra attributes, `<caption>` | `role="grid"`, `aria-label` (root label plus the range description), `aria-labelledby` (only when the root has one), `aria-readonly`, `aria-disabled`; **never** `aria-multiselectable` (a range is one selection) | the table | restore; a generated `id` is removed |
| `grid-header`, `grid-body`, `tr`, `header-cell` | as calendar | as calendar | | as calendar |
| `cell` (`<td>`) | `data-ui-part`, `data-ui-key`, `class`, other attributes, content | `data-ui-state` tokens `selected`, `current`, `disabled`, `invalid`; `data-ui-outside`, `data-ui-unavailable`; **`data-ui-range`** (`start`, `middle`, `end`, `single`; only while `selected`); `aria-selected`, `aria-disabled`, `aria-invalid` | the cell | restore at release |
| `date` (`<button>`) | `type="button"`, initial `tabindex="-1"`, text, `class` | `tabindex` (the single tab stop), native `disabled`, `aria-disabled`, `aria-label`, `aria-current="date"`, `aria-invalid`, `aria-describedby` (the error id, invalid cells), **`aria-description`** (the range prompt, on the focused selectable date only) | the button: focus, click | restore |
| `previous`, `next` (`<button>`), `heading`, `month-picker`, `year-picker`, `status`, `error` | as calendar | as calendar | | as calendar |

The range owner and the pointer owner write **no attribute and no style** of their own; their effects call the calendar handle. The controller writes no inline style, class, colour, font, border or transform (section 8).

### 5.2 Value ownership and requests

1. **Committed range.** Controlled (`value !== undefined`): a completed action emits `ui-value-request` and nothing else changes; the host answers with `update`. Uncontrolled: a request that no listener cancels commits in the next step of the same task, then `ui-value-change` follows if the range changed. No timeout transfers ownership; a host that never answers leaves the value unchanged and **the session ended**.
2. **Proposal construction.** The proposal is `makeRange(anchor, date)`: ordered, inclusive, equal ends allowed. Each end is converted exactly as the source `convertValue`: expressed in the calendar of the existing start (respectively end) value (Gregorian if none) and given that value's time or zone fields when it is a date-time. The `clear` policy proposes `null`. A proposal equal to the accepted range (by `compare` and calendar) is still requested; no change event follows.
3. **Epochs.** Every `update` increments the owners' `epoch`. A commit scheduled by an earlier request carries its epoch; a mismatch is ignored as stale (a host `update` made inside the listener wins).
4. **Session identity.** Every session has an integer `session` that increments whenever a session starts, restarts or ends. Work that outlives the event that produced it (the confirmation of a blur, a touch delay, an outside release delivered late) carries the `session` it saw; a different current `session` rejects it. No obsolete session can commit.
5. **Focus** follows the calendar's channel and epoch rules. The preview is a function of `anchor` and the **accepted** focused date; it is never a second focus value.
6. **Constraint.** Narrowed bounds apply only while an anchor exists (5.3 rule 5) and are never written into `minValue`/`maxValue`.

### 5.3 Selection rules (the session)

1. **Start.** With no anchor, an eligible start (a pointer press, a touch hold or tap, Enter or Space, a virtual click) on a selectable date `d` sets the anchor to `select(d)` (rule 4). Eligible means the calendar is neither disabled nor read-only. The start raises no value request. A pointer start also asks for focus on `d`; a keyboard start asks for focus on the next day, else the previous day, when that day is neither disabled nor outside the new available range (`focusNearestAvailableDate`); a virtual start asks for focus on `d`.
2. **Boundary drag.** With no anchor, a valid (not invalid) committed range, and a mouse, pen or touch press on its start date, the anchor becomes its **end** date and the pointer keeps dragging the start; a press on its end date sets the anchor to its **start**. Releasing on the same cell without leaving it restarts the selection from that date (`RESTART`: anchor becomes that date); releasing elsewhere completes the range with that date.
3. **Complete.** With an anchor, a second activation or a pointer release on a selectable date `d` (other than the cell that started this very press and has not been left) completes the range: `select(d)` proposes `makeRange(anchor, select(d))`. The session ends first in the same step, then the request is raised, then focus is asked for the pressed date. Pressing and releasing the anchor's own cell without leaving it only starts the selection (the next activation completes it); activating the anchor again later completes a one-day range.
4. **`select(d)`** (source `selectDate`): `constrainValue(d, effectiveMin, effectiveMax)`, then `previousAvailableDate(constrained, visibleStart, availability(anchor))`; `null` when no date can be proposed, in which case the activation is ignored and the session state is unchanged.
5. **Contiguity.** With an anchor, `isDateUnavailable` set and `allowsNonContiguousRanges` false, the effective bounds are the tighter of `minValue`/`maxValue` and the contiguous available range around the anchor: walking from the anchor one day at a time in each direction, within one `visibleDuration` of it, to the first unavailable date, the bound is the date before it (the anchor itself when its neighbour is unavailable); no unavailable date within that reach leaves that side unbound (source `nextUnavailableDate`). Cells outside the effective bounds are disabled, previous and next availability uses them, and the labels `First available date` and `Last available date` follow them. With `allowsNonContiguousRanges` true, or without the callback, there is no narrowing and unavailable interior dates are allowed; endpoints are never unavailable because `select` steps back.
6. **Availability argument.** Every call to `isDateUnavailable` passes the current anchor (a `CalendarDate`, or `null` while resting). Changing the anchor therefore replaces the availability function the calendar uses (a new overlay), so unavailability that depends on the anchor is recomputed at once. The committed-range validity check always passes `null`.
7. **Highlight and projection.** While an anchor exists the highlight is `makeRange(anchor, focused)`; otherwise it is the committed range ordered. A date is `selected` when it is inside the highlight and neither disabled nor unavailable, or when it is inside the invalid range and not disabled (the source rule adopted by calendar D-059). The invalid range is the committed range while no anchor exists and the effective invalid flag (the `invalid` option, or an unavailable or out-of-bounds committed endpoint) is set.
8. **`commitBehavior`.** Two triggers apply only while an anchor exists:
   - **Outside release.** A primary-pointer release (not a virtual click) whose target is outside the root, or inside it but not within a `button`, while focus is inside the root. Previous, next, date and picker buttons never trigger it.
   - **Blur.** `focusout` from the root with `relatedTarget` null or outside it. The blur is confirmed in the next task and dismissed when focus is back inside by then, when the blurred element has been removed from the document (a render replaced it; the calendar recovers focus), or when the pointer that caused it went down on a button inside the root and has not been released (WebKit does not focus buttons on a press).
   Then: `select` completes the range from the anchor to the **accepted focused date** (`select(focused)`; reason `outside-release` or `blur`); `clear` raises a value request with `value: null` (reason as above); `reset` ends the session with no request. In all three the session ends first. When `select` finds no date that can be proposed the session ends with no request (RC-06).
9. **Escape.** Escape on a date button while an anchor exists cancels the session (no request) and is neither default-prevented nor stopped, so an enclosing popup also receives it. Escape with no anchor does nothing.
10. **Read-only, disabled and unavailable.** A press on a date that cannot be selected, and every press in read-only mode, only moves focus (the calendar's click path; reason by pointer type). A disabled calendar starts nothing.
11. **Host changes during a session.** `update` with a different committed range (HOST_VALUE), with `disabled` or `readOnly` true, ends the session with no request; any other `update` keeps it and recomputes bounds and availability from the new snapshot (the anchor may now be disabled or unavailable; it stays, and completion applies `select`).

### 5.4 Focus model

Reused from the calendar (calendar contract 5.3, frozen): roving tab stop, acknowledged-render gating, recovery, previous and next hand-off. This family adds only that **the preview follows accepted focus**, so a refused focus request leaves the preview where it was, and that a pointer entering a selectable date raises a focus request (RC-09). A render that removes the focused cell does not end a session; the calendar's recovery focuses the nearest date, which raises the ordinary `focus` request and moves the preview.

### 5.5 Keyboard

The calendar's key map applies unchanged (arrows, Home, End, PageUp, PageDown with and without Shift, RTL reversal; calendar 5.5). Added by this family:

| Key | Result |
| --- | --- |
| Enter, Space (native click with `detail` 0, reason `keyboard`) | no anchor: start at the focused date and advance focus (5.3 rule 1); anchor: complete with the focused date. Not handled in `keydown`; a held Enter activates once (calendar SD-12) |
| Escape | cancel the session (5.3 rule 9) |
| Tab, Shift+Tab | native; leaving the root triggers the `blur` policy while an anchor exists |

Each move raises one `ui-focus-request` (reason `keyboard`); while an anchor exists each accepted move changes the preview. A disabled calendar handles no keys; read-only navigation works and starts nothing.

### 5.6 Pointer, touch and pen

- A **permanent root `pointerdown` listener** releases any implicit pointer capture on the target (touch captures to the pressed button, which would stop `pointerover` reaching other dates) and reports `DOWN` to the pointer owner. Pointer capture is never taken: `internal/gesture.ts` `trackPointer` captures the pointer, so this family does not use it and uses the gesture service only for the `scope.child` pattern.
- While a gesture or a session exists, **document-level `pointerup`, `pointercancel` and a non-passive `touchmove` listener** are held by one child scope; they are acquired in the step that starts a gesture or session and released in the step that ends the last of them (6.4 resources). The document `pointerup` is capture-phase so a host that stops propagation cannot hide a release.
- `pointerover` (delegated on the root, because `pointerenter` does not bubble) reports `ENTER`; `pointerout` of the cell that started the press reports `LEAVE`.
- Mouse and pen start on `pointerdown`; touch arms a 200 ms counted timer (controlled clock) and starts when it fires, or on release if the pointer lifts first (RC-05). While a session exists, touch hover highlights only during a drag; mouse and pen highlight on every entered selectable date.
- A native `click` is ignored when `event.detail > 0` (the pointer path already acted); `detail === 0` is `keyboard` when the modality service last saw a key press, else `virtual`.
- The reason of a pointer-driven request is `pointer`, `touch` or `pen` from the event's `pointerType`.
- While the pointer owner is `armed` or `dragging` for a touch or pen pointer, `contextmenu` is default-prevented (RC-05); otherwise it is left alone (calendar SD-11).
- While `dragging`, the `touchmove` listener prevents scrolling.

### 5.7 Naming, labels, descriptions and announcements

The calendar's naming rules (grid label composition, default names for previous, next and the pickers, heading `aria-hidden`) and the error part wiring apply unchanged. Range additions, all computed by the calendar from the overlay and its strings (the `selectedRangeDescription`, `startRangeSelectionPrompt` and `finishRangeSelectionPrompt` strings are already ported):

- **Endpoint label.** While no anchor exists, the date buttons of the committed range's start and end get the prefix `"<selected range description>, "` before the ordinary label (source). A one-day range uses the `selectedDateDescription` message.
- **Selected description** (announced, K17, D-005): no anchor and a committed range: `selectedRangeDescription` with the range formatted by the calendar's `formatRange` (or `selectedDateDescription` for a one-day range); with an anchor or no range: empty, nothing announced. The announcement is polite, written into the host's `status` part and cleared after 4000 ms, exactly as the calendar's selection message. The visible-range message is the calendar's (only when focus is not in the grids). Neither is announced at attach; without a `status` part nothing is announced and no node is created.
- **Prompt.** The focused selectable date button carries `aria-description` = `startRangeSelectionPrompt` while no anchor exists and `finishRangeSelectionPrompt` while one does; it is absent in read-only and disabled mode and on any other date (SD-R7).

### 5.8 Locale, calendar system, time zone, direction

As calendar 5.9. Added: the initial `selectionAlignment` is `selectionAlignment` when given, else `start` when the value's end date lies after the end of the window that `alignCenter` would give the value's start, else `center` (source `useRangeCalendarState`), evaluated at attach and at each `update`. The `timeZone` default is the start value's zone when it is a `ZonedDateTime`. Values keep the calendar and zone they came in (`convertValue`); the committed range is **never rewritten** by a locale or calendar change, only re-expressed for display.

### 5.9 Facts assumed from engine behaviour, to be measured before implementation

In addition to calendar 5.10 (a) to (f), which hold for the composed attachment and are proved there:

- **A-1.** A real mouse `pointerdown` has non-zero `width` and `height` in Chromium, Firefox and WebKit, so the virtual-pointer guard (`width === 0 && height === 0`) never discards real input. If WebKit reports 0 by 0, the guard becomes "`pointerType` is `''`" and the case 104 records the engine difference.
- **A-2.** While the primary mouse button is down and `mousedown` default is prevented on the date buttons (calendar rule 5.3.8), `pointerover` and `pointerout` still reach the buttons under the pointer in all three engines.
- **A-3.** In WebKit a mouse press on `next` or `previous` blurs the focused date button with `relatedTarget` null and does not focus the pressed button (D-043); in Chromium and Firefox focus moves to the pressed button. The blur rule of 5.3 rule 8 handles both.
- **A-4.** Removing the focused date button fires no `focusout`, or one whose target is no longer connected, in every engine.
- **A-5.** `click.detail` is 0 for an Enter or Space activation and for `element.click()`, and 1 or more for a real mouse press, in every engine (the calendar's 5.10 (b) assumption).
- **A-6.** `PointerEvent.pointerType` of a real Playwright mouse is `mouse` in all engines; touch and pen are simulated (E-1).

Each is asserted by a named case; any engine that disagrees is returned to the orchestrator rather than weakened.

## 6. State machines

Two new flat owners and the calendar's two owners. The new owners never share state; they message each other through events and read the calendar handle only as an **observation** delivered as event data. Every state change enters a transition; DOM listeners only report events; effects report what they observe as events.

| Owner | Machine ID | Count | Lifetime |
| --- | --- | --- | --- |
| element lifecycle | `element-lifecycle` (shared base, unchanged) | one per `ui-range-calendar` | until the element is garbage collected; not counted |
| range selection | `range` | one per `attachRangeCalendar` | attach to destroy |
| pointer | `pointer` | one per `attachRangeCalendar` | attach to destroy |
| calendar model and view | `calendar/calendar`, `calendar/view` (unchanged apart from RC-01) | one each per attachment | owned by the composed calendar attachment |
| previous and next | `button/button` | up to two | the calendar attachment |

There is no announcement, focus or acknowledgement machine here: those are the calendar's.

### 6.1 Range owner (`range`)

States: `starting`, `resting` (no anchor), `choosingEnd` (an anchor exists), `detached` (after destroy; terminal).

Context: `opts` (normalised snapshot: min, max, availability callback, `allowsNonContiguousRanges`, `commitBehavior`, `disabled`, `readOnly`, `invalid`, value control mode, duration), `cal`, `zone`, `value` (accepted `{start, end}` or null), `anchor` (`CalendarDate | null`, display calendar), `session`, `gesture` (the pointer gesture that started this session, or null), `focused` (mirror of the calendar's accepted focused date), `visibleStart`, `epoch`.

Events (data in braces): `INIT {options, cal, zone, focused, visibleStart}`, `UPDATE {options, cal, zone, focused, visibleStart}`, `REFRESH {cal, zone, focused, visibleStart}`, `PREVIEW_END {focused, visibleStart}` (the calendar reported an accepted focus or window change), `FOLLOW {date, reason, originalEvent}`, `PRESS_START {date, gesture, pointerType, delayed}`, `TAP_START {date, pointerType}` (a touch release before the delay), `ACTIVATE {date, reason, originalEvent}` (keyboard or virtual click), `RELEASE {date, gesture, session, pressedHere, pointerType, originalEvent}` (a pointer release on a date), `RESTART {date, gesture}`, `OUTSIDE_RELEASE {session, originalEvent}`, `BLUR {session}`, `CANCEL {reason, session?, gesture?}` (`escape`, `gesture`, `options`), `COMMIT_VALUE {range, reason, epoch}`, `DESTROY`.

Effects: `pushOptions` (call `calendar.update` with the mapped calendar options and the current overlay), `publishOverlay` (build the overlay from this snapshot and call `calendar.setOverlay`), `requestValue {range | null, reason, epoch, originalEvent?}` (run the host callback or dispatch the event; if not cancelled and uncontrolled, queue `COMMIT_VALUE`), `notifyChange`, `follow {date, reason}` (send `FOLLOW` to this owner, queued behind any `COMMIT_VALUE`), `moveFocus {date, reason, originalEvent?}` (`calendar.moveFocus`), `advance {date}` (the keyboard auto-advance, then `moveFocus`), `listen` and `unlisten` (hold or release the document listeners, reported to the glue), `tellPointer {event}` (send `SESSION` to the pointer owner), `release`.

`select(d)` and `makeRange` and the contiguity bounds are pure functions of the context (5.3 rules 3 to 5); the host's `isDateUnavailable` is the only callback a transition may call.

| State | Event | Guard | Next | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| starting | `INIT` | options valid | resting | `opts`, `cal`, `zone`; `value` from `value` or `defaultValue`; control mode fixed; `session` 0, `epoch` 0, `anchor` null; `focused`, `visibleStart` | none (the initial overlay is passed at attach) | accepted |
| resting | `UPDATE` | control mode unchanged | resting | new `opts`; `value` = controlled `value` (else kept); `epoch` + 1; `focused`, `visibleStart` | `pushOptions`, `publishOverlay` | accepted |
| resting | `UPDATE` | the snapshot switches a control mode | resting | none | none | rejected (control mode cannot change) |
| resting | `REFRESH` | `cal`, `zone`, `focused` or `visibleStart` differ | resting | adopt them | `publishOverlay` | accepted |
| resting | `REFRESH` | nothing differs | resting | none | none | ignored |
| resting | `PREVIEW_END` | none | resting | `focused`, `visibleStart` | none (the resting highlight is the committed range) | accepted |
| resting | `PRESS_START` | disabled | resting | none | none | rejected (`disabled`) |
| resting | `PRESS_START` | read-only | resting | none | `moveFocus {date, pointer type}` | accepted (focus only) |
| resting | `PRESS_START` | committed range valid, press on its start or end date (mouse, pen or touch) | choosingEnd | `anchor` := the other end; `session` + 1; `gesture` | `moveFocus {date}`, `listen`, `publishOverlay`, `tellPointer {started}` | accepted (boundary drag) |
| resting | `PRESS_START` | `select(date)` is a date | choosingEnd | `anchor` := it; `session` + 1; `gesture` | `moveFocus {date}`, `listen`, `publishOverlay`, `tellPointer {started}` | accepted |
| resting | `PRESS_START` | `select(date)` is null | resting | none | none | ignored (`no available date`) |
| resting | `TAP_START` | not disabled, not read-only, `select(date)` is a date | choosingEnd | `anchor`; `session` + 1; `gesture` null | `moveFocus {date}`, `listen`, `publishOverlay` | accepted |
| resting | `ACTIVATE` | disabled or read-only | resting | none | none | rejected (`disabled` or `readOnly`) |
| resting | `ACTIVATE` | `select(date)` is a date | choosingEnd | `anchor`; `session` + 1 | `publishOverlay`, `listen`, then `advance {date}` for reason `keyboard` or `moveFocus {date}` for `virtual` | accepted |
| resting | `ACTIVATE` | `select(date)` is null | resting | none | none | ignored (`no available date`) |
| resting | `RELEASE`, `RESTART`, `OUTSIDE_RELEASE`, `BLUR`, `CANCEL` | none | resting | none | none | ignored (`no session`) |
| resting | `COMMIT_VALUE` | uncontrolled and `epoch` equals | resting | `value` | `publishOverlay`, `notifyChange` | accepted |
| resting | `COMMIT_VALUE` | `epoch` differs | resting | none | none | ignored (`stale commit`) |
| resting | `COMMIT_VALUE` | controlled | resting | none | none | rejected (`controlled value waits for the host`) |
| choosingEnd | `PREVIEW_END` | none | choosingEnd | `focused`, `visibleStart` | `publishOverlay` | accepted |
| choosingEnd | `UPDATE` | control mode unchanged; becomes `disabled` or `readOnly`, or the controlled `value` differs from `value` (HOST_VALUE) | resting | new `opts`; `value`; `anchor` null; `session` + 1; `gesture` null; `epoch` + 1 | `pushOptions`, `publishOverlay`, `unlisten`, `tellPointer {ended}` | accepted (the session is invalidated) |
| choosingEnd | `UPDATE` | control mode unchanged and none of the above | choosingEnd | new `opts`; `epoch` + 1 | `pushOptions`, `publishOverlay` | accepted (availability and bounds recomputed) |
| choosingEnd | `UPDATE` | the snapshot switches a control mode | choosingEnd | none | none | rejected |
| choosingEnd | `REFRESH` | `cal`, `zone`, `focused` or `visibleStart` differ | choosingEnd | adopt them; `anchor` re-expressed in a changed `cal` | `publishOverlay` | accepted |
| choosingEnd | `PRESS_START` | none | choosingEnd | none | none | ignored (`session active`; the release completes it) |
| choosingEnd | `TAP_START` | none | choosingEnd | none | none | ignored |
| choosingEnd | `RELEASE` | `session` equals; `pressedHere` (the press that started this session, never left, ended on its own cell) | choosingEnd | none | none | ignored (`start press`) |
| choosingEnd | `RELEASE` | `session` equals; boundary press released on its own cell (`pressedHere` and boundary) | choosingEnd | `anchor` := date; `session` + 1 | `publishOverlay` | accepted (`RESTART`) |
| choosingEnd | `RELEASE`, `ACTIVATE` | `session` equals (ACTIVATE reads the current one); `select(date)` is a date | resting | `anchor` null; `session` + 1; `gesture` null; `epoch` unchanged | `requestValue {makeRange(anchor, it), reason}`, `publishOverlay`, `unlisten`, `tellPointer {ended}`, `follow {date, reason}` (queues `FOLLOW` after the commit) | accepted |
| resting, choosingEnd | `FOLLOW` | not detached | same | none | `moveFocus {date, reason}` | accepted (the source order: select, then focus) |
| choosingEnd | `RELEASE`, `ACTIVATE` | `select(date)` is null | choosingEnd | none | none | ignored (`no available date`) |
| choosingEnd | `RELEASE`, `OUTSIDE_RELEASE`, `BLUR`, `RESTART` | `session` differs | choosingEnd | none | none | ignored (`obsolete session`) |
| choosingEnd | `OUTSIDE_RELEASE`, `BLUR` | `session` equals; policy `select`; `select(focused)` is a date | resting | `anchor` null; `session` + 1 | `requestValue {makeRange(anchor, it), reason}`, `publishOverlay`, `unlisten`, `tellPointer {ended}` | accepted |
| choosingEnd | `OUTSIDE_RELEASE`, `BLUR` | policy `select` and `select(focused)` is null, or policy `reset` | resting | `anchor` null; `session` + 1 | `publishOverlay`, `unlisten`, `tellPointer {ended}` | accepted (no request) |
| choosingEnd | `OUTSIDE_RELEASE`, `BLUR` | policy `clear` | resting | `anchor` null; `session` + 1 | `requestValue {null, reason}`, `publishOverlay`, `unlisten`, `tellPointer {ended}` | accepted |
| choosingEnd | `CANCEL` | reason `escape` or `options`, or reason `gesture` with `gesture` equal to the context's | resting | `anchor` null; `session` + 1; `gesture` null | `publishOverlay`, `unlisten`, `tellPointer {ended}` | accepted (no request) |
| choosingEnd | `CANCEL` | reason `gesture` for another gesture | choosingEnd | none | none | ignored |
| choosingEnd | `COMMIT_VALUE` | as `resting` | choosingEnd | as `resting` | as `resting` | as `resting` (a commit queued by the request that ended the previous session) |
| any but detached | `DESTROY` | none | detached | none | `release` (no request, no notification) | accepted |
| detached | any | none | detached | none | none | ignored (`detached`) |

**Requests.** `requestValue` runs the host callback or dispatches `ui-value-request` (`emit` returns its boolean). Uncontrolled and not cancelled: the runner sends `COMMIT_VALUE` carrying the epoch it was issued under. Controlled or cancelled: nothing follows. The transition has **already** ended the session, so a refusal leaves the accepted value and a resting preview. `publishOverlay` runs once with the pre-commit state and, after an accepted commit, again; the two projections happen in one task and are not announced twice (the announcement depends on the committed range).

**Reentrancy.** `emit`, the callbacks and `isDateUnavailable` call host code. Anything the host sends back (`update`, `refresh`, `destroy`) joins the queue and is processed after the current step; a commit scheduled before such an `UPDATE` is stale by its epoch.

### 6.2 Pointer owner (`pointer`)

States: `idle`, `armed` (touch press waiting for the 200 ms delay), `dragging` (a press that started or changed a selection is held), `detached`.

Context: `gesture` (counter), `pointerId`, `pointerType`, `origin` (ISO date of the cell that started this press), `boundary`, `left` (the pointer has left `origin`), `generation` (of the delay timer), `session` (the range session this gesture started).

Events: `DOWN {date, selectable, pointerType, pointerId, primary, button, virtual, choosing, readOnly, originalEvent}`, `ENTER {date, selectable, pointerType, choosing}`, `LEAVE {date}`, `UP {date | null, kind, pointerType, pointerId, originalEvent}` (`kind`: `cell`, `inside-button`, `inside`, `outside`), `CANCEL {pointerId}`, `TIMER {generation}`, `SESSION {state: started | ended, session, gesture?}` (from the range owner), `DESTROY`. `UP` of kind `outside` or `inside` is reported only while focus is inside the root (observed when the document listener runs). Observations the listeners deliver as data: the date and selectability of the pressed cell (from the descriptor key and the button's native `disabled` and `aria-disabled`, which the calendar owns) and `choosing` (the range owner's current state).

Effects: `startTimer` / `clearTimer` (a counted 200 ms timer carrying `generation`), `toRange {event}` (send `PRESS_START`, `TAP_START`, `RELEASE`, `OUTSIDE_RELEASE`, `CANCEL`), `highlight {date}` (send the range owner `moveFocus` for the pointer's reason), `blockContextMenu` (a flag the `contextmenu` listener reads), `release`.

| State | Event | Guard | Next | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| idle | `DOWN` | `virtual`, not primary, `button` not 0, or the date is not selectable | idle | none | none | ignored |
| idle | `DOWN` | `readOnly` | idle | none | `toRange {PRESS_START}` (focus only) | accepted |
| idle | `DOWN` | mouse or pen, or touch while `choosing` | idle | `gesture` + 1, `pointerId`, `pointerType`, `origin` := date, `left` false | `toRange {PRESS_START {delayed: false}}` | accepted |
| idle | `DOWN` | touch and not `choosing` | armed | as above; `generation` + 1 | `startTimer`, `blockContextMenu` | accepted |
| idle, armed | `SESSION` | `started` for this `gesture` | dragging | `session`; `boundary` from the range owner's answer | `blockContextMenu` for touch and pen | accepted |
| idle | `SESSION` | `ended` | idle | none | none | ignored |
| armed | `TIMER` | `generation` equals | armed | none | `toRange {PRESS_START {delayed: true}}` (the range owner answers `SESSION started`, or not) | accepted |
| armed | `TIMER` | `generation` differs | armed | none | none | ignored (`stale timer`) |
| armed | `UP` | `kind` `cell` | idle | none | `clearTimer`, `toRange {TAP_START}` | accepted (quick tap) |
| armed | `LEAVE`, `CANCEL`, `UP` of another kind | none | idle | none | `clearTimer` | accepted (the press is abandoned) |
| idle, armed, dragging | `ENTER` | `choosing`, `selectable`, and (not touch, or in `dragging`) | same | none | `highlight {date}` | accepted |
| idle, armed, dragging | `ENTER` | otherwise | same | none | none | ignored |
| dragging | `LEAVE` | the date equals `origin` | dragging | `left` true | none | accepted |
| dragging | `UP` | `kind` `cell` | idle | none | `toRange {RELEASE {pressedHere: !left and date equals origin}}`, `release` | accepted |
| dragging | `UP` | `kind` `outside` or `inside` | idle | none | `toRange {OUTSIDE_RELEASE}` | accepted |
| dragging | `UP` | `kind` `inside-button` | idle | none | none | accepted (no policy) |
| idle | `UP` | `kind` `cell`, no gesture (a press while `choosing` that did not start one) | idle | none | `toRange {RELEASE {pressedHere: false}}` | accepted (completion) |
| idle | `UP` | `kind` `outside` or `inside` | idle | none | `toRange {OUTSIDE_RELEASE}` | accepted |
| dragging | `CANCEL` | `pointerId` equals | idle | none | `toRange {CANCEL {gesture}}` | accepted |
| dragging, armed | `SESSION` | `ended` | idle | none | `clearTimer` | accepted (the session ended elsewhere) |
| any but detached | `DESTROY` | none | detached | none | `clearTimer`, `release` | accepted |
| detached | any | none | detached | none | none | ignored |

### 6.3 Composed calendar machines

The calendar's `calendar` (model) and `view` machines and the Button attachments run unchanged inside the composed attachment (calendar contract 6.1 to 6.3). The additions of RC-01 are two model events and one effect:

| State | Event | Guard | Next | Context change | Effect | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| active | `OVERLAY {overlay}` | none | active | `overlay`; effective bounds and availability from the overlay; `selectionText`, `rangeText` | `projectRoot`, `publish {navigate}`, announce for a changed selection text | accepted (no epoch change) |
| active | `MOVE_FOCUS {date, reason}` | the date is enabled and differs from `focused` | active | `pending` | `requestFocus {reason}` | accepted |
| active | `COMMIT_FOCUS`, `UPDATE`, `REFRESH` | the focused date or window start changed | active | as before | `notifyFocus` (after the commit and projection) | accepted |

### 6.4 Lifecycle table (element and handle)

| Situation | Behaviour |
| --- | --- |
| initial attach | `attachRangeCalendar` normalises options, builds the initial overlay (no anchor, the committed range), calls `attachCalendar(root, {…mapped, externalSelection: true, overlay})`, then `lifetime(root, 'range-calendar')`, starts both owners (`INIT`) and installs the permanent root listeners; the first `ui-view-change` follows in a later task (calendar CA-02); no announcement, no request |
| complete options replacement | `range` `UPDATE` (6.1): omitted fields revert; a stale `isDateUnavailable` disappears at once; `pushOptions` calls `calendar.update` (which may issue a revision) then `publishOverlay`; a control-mode switch is rejected and the element restores the last accepted snapshot (D-038) |
| `refresh()` | forwarded to the calendar attachment (environment and parts), then `range` `REFRESH` |
| `refresh({viewRevision: n})` | forwarded; acknowledgement is the calendar's |
| mutation of watched attributes or subtree | the base schedules `refresh()`; the calendar's watched attributes apply; range-specific attributes arrive as ATTRIBUTE option updates |
| structure | `partsComplete()` and `structure()` are the calendar's (at least one owned `grid` part; `[]`) |
| disconnect during a session | the base releases the handle: `preserve()` returns `{defaultValue: value, defaultFocusedValue: focused}` for the channels that are uncontrolled; **the anchor, the preview and every pending confirmation are discarded** with no request and no notification; the document listeners, the touch timer and the pending blur task are released; the calendar attachment is destroyed after the range lifetime |
| reconnect | a new attachment with a new session counter and epoch; the uncontrolled range and focus return; the calendar's revision continues after the previous high-water mark; `autoFocus` applies again |
| adoption into another document | `disconnectedCallback` then `connectedCallback`; the old document's document-level listeners were released at disconnect |
| idempotent `destroy()` | the second call has no effect; late `refresh`, `update`, `focus` calls and late events (a release, a blur confirmation, a timer) find a detached owner and do nothing |
| stale events | a `pointerup`, `click`, blur confirmation, timer or acknowledgement from a destroyed or replaced attachment finds a detached owner or an obsolete session and does nothing |
| `update` with a control-mode switch | rejected (6.1) |

### 6.5 Native observations (read, never duplicated)

| Native fact | Read by | Used for |
| --- | --- | --- |
| `event.target`, `closest('[data-ui-part="date"]')`, the cell's `data-ui-key`, the button's `disabled` and `aria-disabled` (calendar-owned) | listeners | which date was pressed and whether it is selectable |
| `PointerEvent.pointerType`, `button`, `isPrimary`, `pointerId`, `width`, `height` | listeners | gesture eligibility and the request reason |
| `event.detail`, the modality service | the `click` listener | pointer click versus keyboard versus virtual |
| `document.activeElement`, `root.contains(...)`, `relatedTarget`, `target.isConnected` | the `focusout` listener and the blur confirmation task | the blur rule (5.3 rule 8) |
| `calendar.view()` | glue | display calendar, zone, visible start, descriptor cell flags |
| the calendar's `onFocusChange` | glue | `PREVIEW_END` |
| `closest('button')` of the release target | the document `pointerup` listener | the outside-release rule |

### 6.6 Resources

| Resource | Kind | Owner | Released |
| --- | --- | --- | --- |
| attachment `range-calendar` and the composed `calendar`, `button` attachments | attachments | lifetime | destroy |
| machines `range-calendar/range`, `range-calendar/pointer` and the calendar's | machines | | destroy |
| root listeners: `pointerdown`, `pointerover`, `pointerout`, `click`, `keydown` (Escape), `focusout`, `contextmenu` (7 delegated, none per cell) | listeners | lifetime | destroy |
| document listeners: `pointerup` (capture), `pointercancel`, non-passive `touchmove` | listeners | a child scope held while `range` is `choosingEnd` or `pointer` is not `idle` | the step that ends the last of them, or destroy |
| touch delay timer (200 ms) | timers | the `startTimer` effect, generation `generation` | fired, cleared, superseded or destroy |
| blur confirmation task | timers (a message-channel task) | the `focusout` listener, carrying `session` | run, dismissed or destroy |
| the calendar's resources (modality subscription, announcement timer, first-view task) | as calendar 6.6 | the calendar attachment | destroy |

`expectReleased` after unmount must find no range-calendar, calendar, button or machine entry, no timer, frame, listener, subscription or service.

## 7. Public projections

The calendar's projections (calendar contract section 7) apply unchanged, with these range specifics.

| Subject | Projection | Meaning | Source of truth | Semantic / native counterpart |
| --- | --- | --- | --- | --- |
| `ui-range-calendar` | `data-ui-ready="true\|false"` | attached, or waiting/failed | element lifecycle machine | none |
| root | `data-ui-state` tokens, canonical order, subset of `disabled readonly invalid empty` | `disabled`, `readonly` from the options; `invalid`: the effective invalid flag (6.1 rule 7: the option, or a committed endpoint unavailable or outside min/max while no anchor exists); `empty`: no **committed** range (a preview does not clear it) | `range` owner through the overlay, written by the calendar | grid `aria-disabled`, `aria-readonly`; cells `aria-invalid` |
| root | `data-ui-root="range-calendar"` | the family of the composed attachment | range lifetime | none |
| `cell` (`<td>`) | `data-ui-state` tokens `selected current disabled invalid` | `selected`: inside the highlight and neither disabled nor unavailable, or inside the invalid range and not disabled; the others as calendar | `range` owner through the overlay, written by the calendar's `project` | `aria-selected`, `aria-disabled`, `aria-invalid` on the same `<td>` |
| `cell` | `data-ui-range="start\|middle\|end\|single"` | the date's position in the highlight; present only while `selected`; `single` for equal ends; the same projection for a preview and a committed range | the highlight | `aria-selected` (a range is a set of selected cells; the position has no ARIA counterpart) |
| `cell` | `data-ui-outside`, `data-ui-unavailable` | as calendar | calendar | as calendar |
| `date` (`<button>`) | `aria-description` | the start or finish prompt, on the focused selectable date only | `range` owner through the overlay | ARIA |
| other parts | as calendar | | | |

Not projected: a root "choosing" token or attribute (no registered vocabulary describes it; the descriptor's `selection.anchor` and the handle's `anchorValue` carry the fact, and no `loading`, `busy` or `working` state is used for choosing an end), `data-ui-activity`, `data-ui-result`, `pressed` (native `:active`), `highlighted`, `dirty`, `touched`, `data-ui-focus-visible`. No extension attribute is added. Existing CSS aliases: none required.

## 8. Style ownership

None. The controller writes no inline style property, no colour, font, border or transform. `styleOwnership: []` in the spec.

## 9. Acceptance matrix

Projects: **3** means Chromium, Firefox and WebKit with the same assertions. Every case is a named test in `packages/design-system/tests/browser/range-calendar.spec.js` whose title starts with its requirement ID. The spec uses `componentFile` with `entry: '/build/elements/range-calendar.js'`, `tags: ['ui-range-calendar']`, `verifyReleased: expectReleased`, `styleOwnership: []`, `controlledClock: true` and `contextOptions: {locale: 'en-US', timezoneId: 'America/New_York'}`. The controlled clock starts at 2026-01-01T12:00:00Z (+1 s), so today is 2026-01-01 in New York; every date-sensitive case pins its focus (`defaultFocusedValue`) and zone explicitly. The reference month is **March 2026** (Sunday 1 March, 31 days; New York begins daylight saving time on 8 March). Direct-attachment cases import `/build/behaviours/range-calendar.js`. The pointer cases use `pointerPress` and `pointerPressAt` from `support/input.js` (D-047; `release: false` for drags, `page.mouse.move` and `page.mouse.up` for the rest); keyboard is used wherever a requirement is not about the pointer. Engine differences are recorded in a comment and every case keeps an assertion for every engine; no case is skipped.

Fixtures. **F-RC**: `ui-range-calendar` as in 2.2, uncontrolled, `defaultFocusedValue: '2026-03-11'`, with the host render function of 2.3 installed on `ui-view-change` in the `initialise` callback (before first connection). **F-RC2**: F-RC with two `grid` parts, two `heading` parts and `visibleDuration: {months: 2}`. **F-CTL**: F-RC with `value` and `focusedValue` set and listeners on `ui-value-request` and `ui-focus-request` driven by a named policy recorded in `window.__log` (`accept` = update synchronously, `refuse` = cancel, `ignore` = do nothing, `late` = update in a later task). **F-DIR**: a plain `div` with the same parts and `attachRangeCalendar`. **F-GEN**: F-RC with `generate-parts`, empty containers and no host render code. `__log` records every `ui-value-request`, `ui-value-change`, `ui-focus-request` and `ui-view-change` (name, reason, iso detail, revision) and the order of the events. "Focused date" is observed as the `data-ui-key` of `document.activeElement`'s cell and as `range.focusedValue`; "preview" and "committed" are observed through `data-ui-range`, `aria-selected`, `range.highlightedRange`, `range.anchorValue` and `range.value`. "Render" means the F-RC host render has run and acknowledged. A date number such as "10" means March 2026.

Ordering fixed by section 3.3: for a completing action, `ui-value-request`, `ui-value-change` (uncontrolled), then `ui-focus-request`; for a starting action only `ui-focus-request`.

The cases are grouped by requirement. IDs 001 to 014 are the brief's; 101 onwards are new.

### RANGE-CALENDAR-001 selection

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 001 ×3 | brief 001, 4.7 | empty, a range, a reversed host range | F-RC with no value; `defaultValue {2026-03-10, 2026-03-14}`; `defaultValue {2026-03-14, 2026-03-10}` | ready; no `ui-value-request` or `ui-value-change` at attach; the selected cells carry `aria-selected="true"` and the `selected` token, and no other cell does; `data-ui-range` is `start` on 10, `middle` on 11 to 13, `end` on 14 (the reversed value renders identically); root `empty` token iff empty; `range.value` is `null` or the value as given; `view.selection` has `anchor` null and equal `highlight` and `committed` | 3 | `RANGE-CALENDAR-001 initial state <empty\|range\|reversed range>` (generated, 3) |
| 001 | brief 001 | forward two clicks | `pointerPress` 10 then 14 | after the first press: one `ui-focus-request` (reason `pointer`), no value request, `anchorValue` is 10 and the highlight is the single date 10 (`data-ui-range="single"`); after the second: `ui-value-request` (iso 10 to 14, reason `pointer`), then `ui-value-change`, then `ui-focus-request`; anchor null; the cells match the committed range | 3 | `RANGE-CALENDAR-001 two forward clicks select an inclusive range` |
| 001 | brief 001 | reverse two clicks | press 14 then 10 | the request detail is ordered (start 10, end 14) and the committed value is ordered | 3 | `RANGE-CALENDAR-001 two reverse clicks select the same ordered range` |
| 001 | brief 001 | same-day range | press 12, press 12 again | a request for 12 to 12; `data-ui-range="single"` on 12; `ui-value-change` once | 3 | `RANGE-CALENDAR-001 clicking one date twice selects a one-day range` |
| 001 | brief 001 | start press then drag | press 10 with `release: false`, move over 11, 12, 13, 14 with real mouse moves, release on 14 | one `ui-value-request` (10 to 14), one `ui-value-change`; the preview followed the pointer (each entered date raised one focus request, reason `pointer`); the anchor is cleared at release | 3 | `RANGE-CALENDAR-001 dragging from one date to another selects the range` |
| 001 | brief 001 | reverse drag | press 14, drag to 10, release | request 10 to 14 | 3 | `RANGE-CALENDAR-001 dragging backwards selects the ordered range` |
| 001 | 5.3 rule 3 | release on the start cell | press and release on 10 without moving | no value request; `anchorValue` 10; a later press on 13 completes 10 to 13 | 3 | `RANGE-CALENDAR-001 releasing on the pressed date starts a click-click selection` |
| 001 | 5.3 rule 3 | leave and return | press 10, move to 12, back to 10, release | the release on 10 completes a one-day range 10 to 10 (the press had been left) | 3 | `RANGE-CALENDAR-001 returning to the pressed date after leaving it completes a one-day range` |
| 001 ×2 | brief 001, 5.5 | keyboard Enter and Space | focus 10; Enter; ArrowRight ×3; Enter. Then Space on a fresh start | first Enter: anchor 10, one focus request (reason `keyboard`) moving focus to 11, no value request; arrows move the preview; final Enter: one request (iso 10 to 14, reason `keyboard`), one change, no extra focus request | 3 | `RANGE-CALENDAR-001 <Enter\|Space> selects a range from the keyboard` (generated, 2) |
| 001 | brief 001 | keyboard reverse | focus 14; Enter; ArrowLeft ×4; Enter | the request is ordered 10 to 14 | 3 | `RANGE-CALENDAR-001 a keyboard selection that moves backwards is ordered` |
| 001 | 5.3 rule 1 | keyboard advance at the last available day | `maxValue` 2026-03-14; focus 14; Enter | focus moves to 13 (the next day is outside the bounds) | 3 | `RANGE-CALENDAR-001 the keyboard advance goes to the previous day when the next is unavailable` |
| 001 | brief 001 | the three paths agree | produce 10 to 14 by two clicks, by keyboard and by drag, resetting with `update` between runs | the three `ui-value-request` details and the final DOM projections are identical | 3 | `RANGE-CALENDAR-001 two clicks, keyboard and drag converge on the same range` |
| 001 | 5.3 rule 2 | drag the end of a range | `defaultValue 10 to 14`; press 14, drag to 17, release | anchor was 10 (preview 10 to 14 stayed highlighted while pressed), request 10 to 17 | 3 | `RANGE-CALENDAR-001 dragging the end of a range changes it` |
| 001 | 5.3 rule 2 | drag the start of a range | press 10, drag to 7, release | request 7 to 14 | 3 | `RANGE-CALENDAR-001 dragging the start of a range changes it` |
| 001 | 5.3 rule 2 | click a boundary | `defaultValue 10 to 14`; click 14, then click 18 | the first click raises no value request and anchors 14; the second requests 14 to 18 | 3 | `RANGE-CALENDAR-001 clicking a range boundary restarts the selection from it` |
| 001 | 4.1 `onChange` | calendar and time preserved | `defaultValue` of two `ZonedDateTime`s (09:30 and 17:45, Europe/London) and, separately, `CalendarDateTime`s; select a new range | the emitted `value` ends keep each original time and zone class; the ISO `iso` is the Gregorian date at the display zone | 3 | `RANGE-CALENDAR-001 emitted ends keep the original time, zone and calendar` |
| 001 | brief 001 | across two grids | F-RC2: press 28 March and 5 April | the request is 28 March to 5 April; the range is highlighted across both grids | 3 | `RANGE-CALENDAR-001 a range can span two visible grids` |

### RANGE-CALENDAR-002 commit behaviour

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 002 ×6 | brief 002 | policy × trigger | for each of `clear`, `reset`, `select` and each trigger (blur: Tab out of the calendar; outside release: press 10, move outside the calendar, release); `defaultValue 20 to 22`; anchor 10, focused 13 | `select`: one request (reason `blur` or `outside-release`, iso 10 to 13) then `ui-value-change`; `clear`: one request with `value null` then change (value cleared); `reset`: no request, value stays 20 to 22. In all three the anchor and the preview are gone and the log order is as stated | 3 | `RANGE-CALENDAR-002 commitBehavior <clear\|reset\|select> on <blur\|outside release>` (generated, 6) |
| 002 | brief 002 | default | no `commitBehavior`, press 10, Tab away | behaves as `select` | 3 | `RANGE-CALENDAR-002 the default policy is select` |
| 002 | 5.3 rule 8 | policy and refusal | F-CTL `refuse`, policy `clear` and `select` | the request is raised, the accepted value is unchanged, the session has ended | 3 | `RANGE-CALENDAR-002 a refused policy request leaves the accepted value and ends the session` |
| 002 | 5.3 rule 8 | no available date | policy `select`, focus on a disabled-beyond-bound state where `select(focused)` is null | no request; the session ends | 3 | `RANGE-CALENDAR-002 a select policy with no available date ends the session without a request` |
| 002 | 5.3 rule 8 | previous and next never commit | press 10, then press `next` (real click) | the session continues (`anchorValue` still 10, no request); the preview survives the page change; in WebKit the date button blurs with `relatedTarget` null and the blur is dismissed | 3 | `RANGE-CALENDAR-002 pressing the page buttons does not commit a selection` |
| 002 | 5.3 rule 8 | a picker never commits | press 10, change the month picker | the session continues | 3 | `RANGE-CALENDAR-002 using a picker does not commit a selection` |
| 002 | 5.3 rule 8 | release inside but not on a button | press 10, release on the heading | the policy runs (default `select`) | 3 | `RANGE-CALENDAR-002 releasing inside the calendar away from a button applies the policy` |
| 002 | 5.3 rule 8 | blur then release | press 10, click an outside input | one request in total (the blur), none from the later release | 3 | `RANGE-CALENDAR-002 a blur followed by an outside release commits once` |
| 002 | 5.3 rule 8 | blur dismissed | press 10, `focus()` back inside before the next task (in a single `evaluate`) | no request, the session continues | 3 | `RANGE-CALENDAR-002 a blur that returns before it is confirmed is dismissed` |
| 002 | 5.3 rule 8 | render removes the focused cell | press 10, page with `next`, the host replaces the cells | no request; the calendar recovers focus; the session continues | 3 | `RANGE-CALENDAR-002 replacing the focused cell during a render is not a blur` |
| 002 | 5.3 rule 8 | policy replaced mid-selection | press 10, `update` to `clear`, Tab away | the new policy applies | 3 | `RANGE-CALENDAR-002 a policy changed during a selection applies at the next trigger` |
| 002 | 5.3 rule 8 | outside release without a session | no anchor; a real press and release outside the calendar, and a press inside the calendar's heading | no request, no state change | 3 | `RANGE-CALENDAR-002 an outside release with no selection in progress does nothing` |

### RANGE-CALENDAR-003 availability and contiguity

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 003 | brief 003 | contiguous, unavailable after the anchor | `isDateUnavailable` true for 14; anchor 10 | cells 14 and later are disabled while choosing (native `disabled`), 13 is the last enabled and labelled "Last available date"; pressing 18 is impossible; completing 10 to 13 re-enables 14 onwards | 3 | `RANGE-CALENDAR-003 a contiguous range stops before the first unavailable date` |
| 003 | brief 003 | contiguous, unavailable before the anchor | unavailable 6; anchor 10 | cells up to 6 are disabled, 7 is labelled "First available date" | 3 | `RANGE-CALENDAR-003 a contiguous range stops after the previous unavailable date` |
| 003 | brief 003 | non-contiguous allowed | `allowsNonContiguousRanges`, unavailable 14; select 10 to 18 | the request is 10 to 18; 14 has `aria-disabled`, no `selected` token and no `data-ui-range` while 13 is `middle`; no narrowing while choosing | 3 | `RANGE-CALENDAR-003 a non-contiguous range may contain an unavailable date` |
| 003 | brief 003 | endpoints are never unavailable | non-contiguous, press on an unavailable date; press with focus on one at completion by Enter | a press on an unavailable date raises a focus request only; Enter on it does nothing | 3 | `RANGE-CALENDAR-003 an unavailable date cannot be an endpoint` |
| 003 | brief 003 | anchor-dependent availability | `isDateUnavailable(date, anchor)` makes dates before the anchor unavailable | resting: the callback is called with `anchor` null; choosing: with the anchor as a `CalendarDate`; dates before the anchor are unavailable while it exists; after completion they are available again | 3 | `RANGE-CALENDAR-003 availability is recomputed with the current anchor` |
| 003 | brief 003 | callback changes mid-selection | press 10; `update` with a different `isDateUnavailable` (new blocked date 12) | bounds and cells recompute at once; the session continues with the anchor; the old callback is never called again | 3 | `RANGE-CALENDAR-003 replacing the availability callback during a selection recomputes the bounds` |
| 003 | brief 003 | adjacent unavailable date | unavailable 11, anchor 10, contiguous | the upper bound is the anchor itself: only 10 (and earlier) can be chosen; keyboard advance moves to 9 | 3 | `RANGE-CALENDAR-003 an unavailable neighbour limits the range to the anchor side` |
| 003 | 5.3 rule 5 | scan reach | unavailable date 45 days after the anchor, one-month duration | no narrowing on that side | 3 | `RANGE-CALENDAR-003 an unavailable date beyond one visible duration does not limit the range` |
| 003 | 4.1 | committed range with an unavailable interior date | `defaultValue 10 to 18`, unavailable 14, contiguous | the range is valid (only the endpoints are checked); no `invalid` token | 3 | `RANGE-CALENDAR-003 only the endpoints of a committed range are checked for availability` |
| 003 | 4.1 | committed endpoint becomes unavailable | `update` making 14 unavailable | root `invalid`, the range's cells `aria-invalid` and still selected | 3 | `RANGE-CALENDAR-003 an endpoint that becomes unavailable makes the committed range invalid` |

### RANGE-CALENDAR-004 bounds, disabled, read-only

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 004 | brief 004 | min and max | `minValue` 5, `maxValue` 20; select 6 to 19 | dates outside are disabled and cannot be pressed; the request is 6 to 19; previous or next is disabled when the whole neighbouring window lies outside | 3 | `RANGE-CALENDAR-004 dates outside min and max cannot be selected` |
| 004 | brief 004 | constrained completion | `maxValue` 20; anchor 10; press `Enter` while focus is on 20 | the proposal ends at 20 | 3 | `RANGE-CALENDAR-004 a completion at the bound uses the bound` |
| 004 | brief 004 | committed range outside the bounds | `defaultValue 1 to 30`, bounds 5 to 20 | root `invalid`; the in-bounds cells selected and `aria-invalid`; the error part visible | 3 | `RANGE-CALENDAR-004 a committed range outside min and max is invalid` |
| 004 | brief 004 | disabled calendar | `disabled`; every input | no request, no anchor, no focus request; every date and the page buttons natively `disabled`; root `disabled`; `update` to enabled restores | 3 | `RANGE-CALENDAR-004 a disabled calendar starts nothing` |
| 004 | RC-06 | disabled mid-selection | press 10; `update {disabled: true}` then `false` | the session ended with no request; the preview is gone; after re-enabling nothing is anchored | 3 | `RANGE-CALENDAR-004 disabling the calendar ends a selection in progress` |
| 004 | brief 004 | read-only navigation | `readOnly`, `defaultValue 10 to 14`; arrows, PageDown, real press on 20, Enter | focus moves; a press raises a focus request only; Enter starts nothing; root `readonly`; `aria-readonly` on the grid; the range stays highlighted | 3 | `RANGE-CALENDAR-004 a read-only calendar navigates but selects nothing` |
| 004 | RC-06 | read-only mid-selection | press 10; `update {readOnly: true}` | the session ends with no request | 3 | `RANGE-CALENDAR-004 making the calendar read-only ends a selection in progress` |
| 004 | brief 004 | disabled versus unavailable | a date beyond `maxValue` and an unavailable date | the disabled one has native `disabled` and cannot be focused; the unavailable one is focusable with `aria-disabled="true"`, `data-ui-unavailable`, and Enter does nothing | 3 | `RANGE-CALENDAR-004 disabled dates are not focusable and unavailable dates are` |
| 004 | brief 004 | invalid option | `invalid` with `defaultValue`; then start a selection | root `invalid`, the committed cells invalid and selected, error part visible; while an anchor exists the cells are not invalid and the root token stays | 3 | `RANGE-CALENDAR-004 the invalid option marks a committed range and not a preview` |
| 004 | brief 004 | min/max labels | bounds 5 and 20 | the labels of 5 and 20 carry "First available date" and "Last available date" | 3 | `RANGE-CALENDAR-004 the bound dates are labelled` |

### RANGE-CALENDAR-005 controlled races and session identity

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 005 | brief 005 | refused complete range | F-CTL with `refuse`; two clicks | one request; no change event; `range.value` and `aria-selected` show the old range; the anchor is cleared; no preview remains | 3 | `RANGE-CALENDAR-005 a refused controlled range leaves the old range and no draft` |
| 005 | brief 005 | ignored | F-CTL with `ignore` | the same as refusal; a later host `update` is accepted normally | 3 | `RANGE-CALENDAR-005 an unanswered controlled request never becomes the value` |
| 005 | brief 005 | accepted synchronously | F-CTL with `accept` | the range appears after the listener returns; no `ui-value-change`; one request | 3 | `RANGE-CALENDAR-005 a synchronously accepted controlled range is applied once` |
| 005 | brief 005 | accepted late | F-CTL with `late` | the old range stays until the later task, then the new one | 3 | `RANGE-CALENDAR-005 a late controlled acceptance replaces the range then` |
| 005 | brief 005 | host replaces the range mid-selection | press 10; `update {value 20 to 22}`; move over 14; release outside | the session ended at the `update` (no preview, anchor null, value 20 to 22); the release and the outside pointer produce no request | 3 | `RANGE-CALENDAR-005 replacing the host range during a selection invalidates the session` |
| 005 | brief 005 | stale blur confirmation | press 10; in one `evaluate`: `blur()` the date then `update {value}` | no value request (the confirmation carries the old session) | 3 | `RANGE-CALENDAR-005 a blur confirmed after a host replacement does not commit` |
| 005 | brief 005 | new session after the old one | session A, host replace, session B started at once; deliver the old confirmation | B is intact and completes normally | 3 | `RANGE-CALENDAR-005 a late event for an old session does not affect the new one` |
| 005 | 5.3 rule 11 | equal value keeps the session | press 10; `update` with the same range as a new object | the session continues | 3 | `RANGE-CALENDAR-005 an update that does not change the range keeps the session` |
| 005 | 5.2 rule 3 | host update inside the listener wins | a `ui-value-request` listener calls `update` with another range synchronously (uncontrolled) | the host range wins; no `ui-value-change` for the stale commit | 3 | `RANGE-CALENDAR-005 a host update made in the request listener wins over the commit` |
| 005 | brief 005 | refused uncontrolled request | `preventDefault()` on the request | no change event, value unchanged, the session ended | 3 | `RANGE-CALENDAR-005 a cancelled uncontrolled request keeps the old range` |

### RANGE-CALENDAR-006 cancelled and abandoned gestures

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 006 | brief 006 | cancelled gesture (simulation) | press 10 with a real mouse, then dispatch a `pointercancel` for that pointer (labelled simulation: the OS cancels touch pointers; real input cannot) | the session started by that gesture is discarded with no request; the document listeners are released; later events do nothing | 3 | `RANGE-CALENDAR-006 a cancelled pointer gesture discards its selection and releases its listeners` |
| 006 | brief 006 | cancel does not end an older session | click 10 (session), then start a second press and cancel it | the first session survives | 3 | `RANGE-CALENDAR-006 cancelling a later press does not end an earlier selection` |
| 006 | brief 006 | disconnect while dragging | press 10, hold, remove the element, release the mouse | no request, no change event, no thrown error, no document listener left | 3 | `RANGE-CALENDAR-006 disconnecting during a drag ends it without a notification` |
| 006 | brief 006 | `destroy()` while dragging | F-DIR, press and hold, `destroy()`, release | the same; the handle's late calls are ignored | 3 | `RANGE-CALENDAR-006 destroying during a drag ends it without a notification` |
| 006 | brief 006 | touch delay pending at destroy (simulation) | dispatched touch `pointerdown`, `destroy()`, advance the clock past 200 ms | no anchor appears; no timer remains | 3 | `RANGE-CALENDAR-006 a pending touch delay does not start a selection after destroy` |
| 006 | brief 006 | blur confirmation pending at disconnect | press 10, blur, remove the element before the task runs | no request | 3 | `RANGE-CALENDAR-006 a pending blur confirmation does nothing after disconnect` |
| 006 | brief 006 | no pointer capture | press and drag; read `hasPointerCapture` of the pressed button | never captured during the gesture (platform observation) | 3 | `RANGE-CALENDAR-006 the gesture never holds pointer capture` |

### RANGE-CALENDAR-007 grids, endpoints and independent facts

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 007 | brief 007 | two grids | F-RC2 with `defaultValue 28 March to 5 April` | exactly one `<td>` carries `start` (28 March) and one `end` (5 April); the endpoint's adjacent-month duplicate in the other grid is disabled and carries no `data-ui-range` and no `selected` | 3 | `RANGE-CALENDAR-007 endpoints appear once across two grids` |
| 007 | brief 007 | descriptor metadata | read `range.view.view.selection` and the cell fields at rest and while choosing | `anchor`, `highlight` and `committed` are separate: while choosing `committed` is unchanged and `highlight` differs; `cell.range` matches `data-ui-range` | 3 | `RANGE-CALENDAR-007 the descriptor keeps anchor, highlight and committed range separate` |
| 007 | brief 007 | today and focus are independent | a range not containing today or the focused date | today has the `current` token and `aria-current`, the focused date is the only tab stop, neither is `selected`; moving focus does not change the committed range | 3 | `RANGE-CALENDAR-007 today and focus do not depend on the selection` |
| 007 | brief 007 | week duration | `visibleDuration {weeks: 2}`; select across | no outside-month cells; the range is highlighted across rows | 3 | `RANGE-CALENDAR-007 a week duration highlights across rows` |
| 007 | brief 007 | day duration | `visibleDuration {days: 3}` | three columns; the range and bounds follow the window | 3 | `RANGE-CALENDAR-007 a short day duration selects within the window` |
| 007 | brief 007 | `data-ui-range` positions | ranges of one day, two days and five days | `single`; `start` and `end`; `start`, three `middle`, `end` | 3 | `RANGE-CALENDAR-007 every range position is projected` |
| 007 | RC-07 | unavailable interior date | non-contiguous with an unavailable interior date | no `data-ui-range` on it; its neighbours are `middle` or an endpoint | 3 | `RANGE-CALENDAR-007 an unavailable interior date has no range position` |
| 007 | brief 007 | window shows only part of the range | committed range 28 March to 5 April, one grid on March | 28 to 31 March selected, the cells of April are not rendered; paging shows the rest highlighted | 3 | `RANGE-CALENDAR-007 a range partly outside the window renders its visible part` |

### RANGE-CALENDAR-008 descriptor rendering and stale acknowledgements

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 008 | brief 008 | selection issues no revision | record `ui-view-change` revisions; press, hover, complete, cancel, `update` value | the revision does not change for any selection, preview, anchor or value change; only paging or an options change that alters structure issues one | 3 | `RANGE-CALENDAR-008 selection and preview never issue a new view revision` |
| 008 | brief 008 | shared host renderer | the 2.3 render function unchanged | a full select-and-complete flow works with it | 3 | `RANGE-CALENDAR-008 the shared descriptor renderer drives a range selection` |
| 008 | brief 008 | stale acknowledgement | page `next` (revision 2 pending, host holds the render), `update {value: 20 to 22}`, acknowledge 1, then 2 | acknowledging 1 is ignored; after 2 the projection shows 20 to 22, never the previous endpoints | 3 | `RANGE-CALENDAR-008 a stale acknowledgement does not restore old selection endpoints` |
| 008 | brief 008 | preview while a render is pending | press 10, page `next`, accept a focus move before acknowledging | nothing is projected until acknowledgement; then the latest preview is shown | 3 | `RANGE-CALENDAR-008 a preview changed while a render is pending is projected at acknowledgement` |
| 008 | brief 008 | focus references | `focus()` and a pending focus intent before acknowledgement | no stale cell is focused; focus lands on the acknowledged cell | 3 | `RANGE-CALENDAR-008 focus waits for the current render` |
| 008 | brief 008 | generated parts | F-GEN | the renderer fills the grids, acknowledges itself, and a range can be selected without host code | 3 | `RANGE-CALENDAR-008 generate-parts renders a selectable range grid` |

### RANGE-CALENDAR-009 initialisation, readiness, upgrade

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 009 | brief 009 | innerHTML | F-RC set by `innerHTML` | `data-ui-ready="true"`; `role="application"`; the grid has `role="grid"` and an `aria-label` made of the root label and the range ("Trip dates, March 2026"); previous and next have default names; the heading is `aria-hidden`; no `aria-multiselectable`; no stylesheet loaded; `data-ui-root="range-calendar"` | 3 | `RANGE-CALENDAR-009 innerHTML initialisation is ready with names and roles` |
| 009 | brief 009 | upgrade | an un-upgraded element created in an inert template, `options` assigned, then connected | the assigned options (value, policy) apply at upgrade | 3 | `RANGE-CALENDAR-009 properties assigned before upgrade are recovered` |
| 009 | brief 009 | labelledby | root `aria-labelledby` | the grid is labelled by its own generated id plus the root's | 3 | `RANGE-CALENDAR-009 a labelled-by root names the grid` |
| 009 | brief 009 | cell labels | committed range | start and end buttons are labelled "Selected Range: … to …, <date> selected"; interior dates "<date> selected"; today and bounds as calendar | 3 | `RANGE-CALENDAR-009 range endpoints are labelled with the range description` |
| 009 | brief 009 | attributes | `commit-behavior`, `allows-non-contiguous-ranges`, `min-value`, `max-value`, an invalid enum value | each maps to its option; an invalid value is "not set"; changing an attribute updates the option | 3 | `RANGE-CALENDAR-009 scalar attributes map to options` |
| 009 | 2.1 | missing grid | no grid part | the element stays waiting (`data-ui-ready="false"`), no error; adding the grid readies it | 3 | `RANGE-CALENDAR-009 a missing grid keeps the element waiting` |
| 009 | 2.1 | non-table grid | the grid is a `<div>` | reported with `reportError` and unready until fixed | 3 | `RANGE-CALENDAR-009 a grid that is not a table is reported` |
| 009 | 2.2 | readiness before render | read the element before any render | ready, no cell projected, no tab stop taken by the controller | 3 | `RANGE-CALENDAR-009 nothing is projected before the first acknowledged render` |

### RANGE-CALENDAR-010 option replacement, part replacement, one action one request

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 010 | brief 010 | complete snapshot | set `.options` with `commitBehavior: 'clear'`, bounds and `allowsNonContiguousRanges`, then a snapshot without them | the omitted fields revert to defaults (`select`, unbounded, contiguous) | 3 | `RANGE-CALENDAR-010 a complete options snapshot reverts omitted fields` |
| 010 | brief 010 | stale callback | replace `isDateUnavailable` | the old callback is never called again | 3 | `RANGE-CALENDAR-010 a replaced availability callback disappears` |
| 010 | brief 010 | part replacement | replace the grid table, then the `next` button, then the status part, while resting and while choosing | parts rebind; the session survives a part replacement; semantics return on the new nodes after acknowledgement | 3 | `RANGE-CALENDAR-010 replaced parts are rebound and a selection survives` |
| 010 | brief 010 | nested boundary | a nested `ui-calendar` inside the root | its parts and clicks are not this calendar's; selecting inside it does not start a range | 3 | `RANGE-CALENDAR-010 a nested calendar's parts are excluded` |
| 010 | brief 010 | one action, one request | count `ui-value-request` per completed action across mouse, keyboard and a policy trigger | exactly one each | 3 | `RANGE-CALENDAR-010 one user action produces one request` |
| 010 | brief 010 | `refresh()` | `refresh()` with no argument and a changed host attribute | reconciles, never acknowledges a pending render | 3 | `RANGE-CALENDAR-010 refresh without a revision never acknowledges` |
| 010 | brief 010 | attribute and option precedence | `.options` field, then attribute, then default | as conventions section 4 | 3 | `RANGE-CALENDAR-010 option sources follow the documented precedence` |
| 010 | 3.1 | invalid update | `update` with an invalid option | throws; the last accepted snapshot is restored; a session in progress is unaffected | 3 | `RANGE-CALENDAR-010 a refused update leaves state and session unchanged` |

### RANGE-CALENDAR-011 controlled channels

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 011 ×3 | brief 011 | value channel | F-CTL: reject one request, accept the next synchronously, then supply an external replacement (`update` with another range and with `null`) | committed value, `aria-selected` cells, `data-ui-range` and `range.value` agree at each step; an `update` emits no request or change | 3 | `RANGE-CALENDAR-011 value channel: <reject\|accept\|external replacement>` (generated, 3) |
| 011 ×3 | brief 011 | focus channel | F-CTL controlled `focusedValue`: refuse a key move (the preview does not follow), accept a move, external replacement | the accepted focus and the preview agree; a refused move leaves the preview | 3 | `RANGE-CALENDAR-011 focus channel: <reject\|accept\|external replacement>` (generated, 3) |
| 011 | brief 011 | controlled preview follows accepted focus | controlled focus, anchor 10, hover 14 refused then accepted | the preview is 10 to 14 only after acceptance | 3 | `RANGE-CALENDAR-011 the preview follows the accepted focused date` |
| 011 | brief 011 | `null` versus `undefined` | `value: null` (controlled empty), `value: undefined` (uncontrolled) | `null` keeps the host in control; `undefined` selects uncontrolled | 3 | `RANGE-CALENDAR-011 null is a controlled empty range and undefined is uncontrolled` |
| 011 | 3.1 | mode switch | `update` switching `value` or `focusedValue` between controlled and uncontrolled | rejected; state unchanged; the element restores its snapshot | 3 | `RANGE-CALENDAR-011 switching control mode is rejected` |
| 011 | brief 011 | options update emits nothing | `update` of value and focus | no request, no change event, no focus request | 3 | `RANGE-CALENDAR-011 an options update emits no user request` |
| 011 | brief 011 | submitted value | n/a | **Not applicable**: a range calendar has no form value (4.7, calendar CA-07); the date range picker owns submission | n/a | not a case; reason recorded here |

### RANGE-CALENDAR-012 lifecycle and races

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 012 | brief 012 | disconnect mid-selection, reconnect | press 10, remove the element, reconnect the same one | the uncontrolled committed range and focused date return; the anchor and preview do not; `anchorValue` null; a `ui-view-change` follows with a larger revision | 3 | `RANGE-CALENDAR-012 reconnecting restores the range but not a selection in progress` |
| 012 | brief 012 | replace fixture, use old targets | keep the old date buttons, replace the fixture, press and release on them | nothing happens on the new instance | 3 | `RANGE-CALENDAR-012 events on removed targets do nothing` |
| 012 | brief 012 | timers | touch delay armed, announcement clear pending, blur task pending at disconnect (controlled clock) | none fires later | 3 | `RANGE-CALENDAR-012 timers and tasks do not outlive the attachment` |
| 012 | brief 012 | document listeners | press and hold, disconnect | the diagnostics show no document listener after disconnect | 3 | `RANGE-CALENDAR-012 document listeners are released on disconnect` |
| 012 | brief 012 | direct destroy idempotent | F-DIR `destroy()` twice, then late `update`, `refresh`, `focus` | no effect, no throw | 3 | `RANGE-CALENDAR-012 destroy is idempotent and late calls are ignored` |
| 012 | brief 012 | announcements after destroy | select, destroy before the 4000 ms clear | no write after destroy; the status text is restored per D-005 | 3 | `RANGE-CALENDAR-012 announcements stop at destroy` |
| 012 | 6.4 | `autoFocus` | `auto-focus` | focus once after the first acknowledged render; a reconnect applies it again | 3 | `RANGE-CALENDAR-012 autoFocus focuses once per attachment` |
| 012 | 6.4 | adoption | move the element into an iframe document | released from the old document, working in the new one | 3 | `RANGE-CALENDAR-012 adoption into another document rebinds the document listeners` |
| 012 | brief 012 | second attach refused | `attachRangeCalendar` twice, `attachCalendar` on a range root | each throws `… is already attached` | 3 | `RANGE-CALENDAR-012 a root cannot hold two calendar attachments` |

### RANGE-CALENDAR-013 independence, nesting, ownership

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 013 | brief 013 | two instances | two range calendars; select in each, one controlled and one not | values, previews, generated ids, tab stops, focus and events stay independent | 3 | `RANGE-CALENDAR-013 two range calendars are independent` |
| 013 | brief 013 | range beside a calendar | a `ui-calendar` and a `ui-range-calendar` | selecting in one does not affect the other; part queries do not cross | 3 | `RANGE-CALENDAR-013 a calendar and a range calendar do not interfere` |
| 013 | brief 013 | nested composition | a range calendar inside a host container that has its own listeners | focus and events remain with the right instance; the host container's `pointerup` handler still runs | 3 | `RANGE-CALENDAR-013 a nested composition keeps events and focus separate` |
| 013 | brief 013 | restore only what is still ours | after attach, the host changes `aria-label`, a cell's `class` and a button's `tabindex`; destroy | later host changes survive; attributes still equal to our last write are restored; `data-ui-root` is absent (the original) | 3 | `RANGE-CALENDAR-013 destroy restores only controller-owned values that still match` |
| 013 | RC-02 | destroy order | inspect `data-ui-root` after a normal destroy and after destroying only the range lifetime path | never `calendar` after destroy | 3 | `RANGE-CALENDAR-013 data-ui-root is restored to its original value` |
| 013 | brief 013 | ids | two instances with generated ids | distinct, removed at destroy | 3 | `RANGE-CALENDAR-013 generated ids are unique and removed` |
| 013 | brief 013 | host listeners on the root | the host stops propagation of `pointerup` and `click` in a bubbling handler | the document capture listener still ends the gesture | 3 | `RANGE-CALENDAR-013 a host that stops propagation cannot hide a release` |

### RANGE-CALENDAR-014 repeatability

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 014 ×2 | brief 014 | repeat and alternative order | a fixed sequence (select, cancel, policy, controlled, lifecycle) run twice on the same page and then in a deterministic alternative order | after each `innerHTML` replacement the leak and reset assertions return to the recorded baseline; a failure names its requirement ID | 3 | `RANGE-CALENDAR-014 the selection sequence repeats <in order\|in the alternative order>` (generated, 2) |

### New requirements (101 onwards)

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 101 | 5.3 rule 9 | Escape cancels | press 10, Escape | the anchor and the preview are gone, no request, the value unchanged; the event was not default-prevented | 3 | `RANGE-CALENDAR-101 Escape cancels a selection in progress` |
| 101 | 5.3 rule 9 | Escape propagates | a listener on an ancestor | it receives the Escape | 3 | `RANGE-CALENDAR-101 Escape is not stopped so an enclosing popup also closes` |
| 101 | 5.3 rule 9 | Escape at rest, then a fresh start | Escape with no anchor; then Enter | Escape does nothing; the next Enter starts normally | 3 | `RANGE-CALENDAR-101 Escape with no selection does nothing` |
| 101 | 5.3 rule 9 | Escape during a drag | press 10, hold, Escape, release | the session is cancelled; the release makes no request | 3 | `RANGE-CALENDAR-101 Escape during a drag cancels it` |
| 102 | 3.1 | direct misuse | disconnected root; second `attachRangeCalendar`; no grid part | each throws; the third names the grid | 3 | `RANGE-CALENDAR-102 attachRangeCalendar rejects a disconnected, doubled or gridless root` |
| 102 ×4 | 3.1 | invalid options by group | range value shape (`{start}` only, a number, an unparsable string); `commitBehavior: 'x'`, `allowsNonContiguousRanges: 1`, `isDateUnavailable: 1`; the calendar's shared rules (`focusedValue: null`, `minValue` after `maxValue`, `visibleDuration {}`); environment and booleans (`locale: 'not a tag'`, `timeZone: 'Nowhere/Land'`, `disabled: 'yes'`) | each throws `TypeError` before anything is touched; the element reports it and stays unready; on `update` the last snapshot is restored and the setter throws | 3 | `RANGE-CALENDAR-102 invalid options: <range value\|range options\|shared options\|environment and booleans>` (generated, 4) |
| 102 | 3.1 | valid edge input | a reversed range, equal ends, a range outside the bounds, ISO date-time strings, `value: null` | accepted | 3 | `RANGE-CALENDAR-102 reversed, equal and out-of-bounds ranges are valid input` |
| 103 | 5.7 | range announcement | complete 10 to 14 | the status text is the range description and is cleared at 4000 ms (3999 ms still present); `role="status"`, `aria-live="polite"` | 3 | `RANGE-CALENDAR-103 a committed range is announced and cleared after four seconds` |
| 103 | 5.7 | one-day range | complete 12 to 12 | the single-date message | 3 | `RANGE-CALENDAR-103 a one-day range uses the single date message` |
| 103 | 5.7 | nothing while choosing | start a selection, move | no selection announcement | 3 | `RANGE-CALENDAR-103 nothing is announced while the end is being chosen` |
| 103 | 5.7 | host change | controlled value accepted | announced like a user commit | 3 | `RANGE-CALENDAR-103 an accepted host range is announced like a user one` |
| 103 | 5.7 | prompts | focus a selectable date resting and choosing; read-only; unavailable focus | `aria-description` is the start prompt, then the finish prompt; absent in read-only, disabled and on an unavailable date; only on the focused date | 3 | `RANGE-CALENDAR-103 the range prompts follow the session` |
| 103 | 5.7 | nothing at attach or no status | attach; unchanged `update`; no status part | no write; no node in `body` | 3 | `RANGE-CALENDAR-103 nothing is announced at attach or without a status part` |
| 104 | 5.6 | reasons | a real mouse selection; Enter; `element.click()` (virtual) | reasons `pointer`, `keyboard`, `virtual`; touch and pen reasons are proved in 105 | 3 | `RANGE-CALENDAR-104 the request reason names the input kind` |
| 104 | RC-05 | context menu | dispatch `contextmenu` while resting, and during a gesture started by a dispatched touch or pen press (labelled simulation) | prevented only in the second case | 3 | `RANGE-CALENDAR-104 the context menu is blocked only during a touch or pen gesture` |
| 104 | A-1 | virtual pointer | a dispatched zero-sized `pointerdown` then `click` with `detail` 0 (labelled simulation) | the pointer path ignores it; the click selects once (virtual) | 3 | `RANGE-CALENDAR-104 a zero-sized pointer is treated as virtual` |
| 104 | 5.6 | click after pointer | real press | the trailing click (`detail` at least 1) makes no second request | 3 | `RANGE-CALENDAR-104 the click after a pointer press is ignored` |
| 104 | 5.6 | pointer capture released | dispatch `pointerdown` after `setPointerCapture` on the pressed date (labelled simulation) | capture is released, so `pointerover` reaches the next date | 3 | `RANGE-CALENDAR-104 an implicit pointer capture is released at pointerdown` |
| 105 | RC-05 | touch delay (simulation) | dispatched touch down, advance 199 ms, then 1 ms | no anchor until 200 ms | 3 | `RANGE-CALENDAR-105 a touch press starts a selection after the delay` |
| 105 | RC-05 | quick tap (simulation) | dispatched touch down and up before 200 ms | the selection starts on release; a second tap completes it with reason `touch` | 3 | `RANGE-CALENDAR-105 a quick touch tap starts on release and a second tap completes` |
| 105 | RC-05 | touch hover only while dragging (simulation) | dispatched touch events | hover highlights only after the delay | 3 | `RANGE-CALENDAR-105 touch hover highlights only during a drag` |
| 105 | RC-05 | touch scroll guard (simulation) | dispatched `touchmove` while dragging and while resting | prevented only while dragging | 3 | `RANGE-CALENDAR-105 touch scrolling is blocked only while dragging` |
| 105 | RC-05 | leaving an armed press (simulation) | touch down, `pointerout` of the cell before 200 ms | the press is abandoned and no selection starts | 3 | `RANGE-CALENDAR-105 leaving the cell abandons an armed touch press` |
| 105 | RC-05 | pen starts like mouse (simulation) | dispatched pen down, then up on another date | the selection starts on press and completes with reason `pen` | 3 | `RANGE-CALENDAR-105 a pen press behaves like a mouse press` |
| 106 | 5.5 | held Enter | Enter with `repeat` | activates once | 3 | `RANGE-CALENDAR-106 a held Enter starts or completes only once` |
| 106 | 5.3 rule 1 | auto-advance with a refused focus request | F-CTL focus `refuse`; Enter at 10 | the anchor is set; focus and preview stay at 10; the next Enter completes a one-day range | 3 | `RANGE-CALENDAR-106 the keyboard advance is a focus request the host may refuse` |
| 106 | 5.5 | extending with keys | anchor 10; PageDown, Shift+PageDown, Home, End, arrows | each accepted move changes the preview to anchor-to-focus; refused moves do not | 3 | `RANGE-CALENDAR-106 navigation keys extend the preview` |
| 106 | 5.5 | RTL | `dir="rtl"` | ArrowLeft extends later; the ordered range is correct | 3 | `RANGE-CALENDAR-106 arrow keys extend the preview in the reading direction` |
| 106 | 5.5 | Tab away commits | anchor 10, focus 13, Tab | the blur policy runs (default: request 10 to 13) | 3 | `RANGE-CALENDAR-106 tabbing away applies the policy` |
| 106 | 5.5 | modifier keys | Ctrl+Enter, Meta+Space | not handled; no session | 3 | `RANGE-CALENDAR-106 modified Enter and Space do not select` |
| 107 | 5.3 | paging while choosing | anchor 10, press next, then Page keys | the session and the preview survive; completing on April works; previous and next availability uses the narrowed bounds | 3 | `RANGE-CALENDAR-107 paging during a selection keeps the session` |
| 107 | 5.8 | initial window | `defaultValue` whose end is far after its start, and a short one | the first window shows the start only when the end falls outside the centred window, else is centred; an explicit `selectionAlignment` wins | 3 | `RANGE-CALENDAR-107 the initial window follows the value` |
| 107 | 4.1 | default focus | `defaultValue` without `defaultFocusedValue` | focus starts on the value's start | 3 | `RANGE-CALENDAR-107 the default focus is the start of the value` |
| 107 | 5.3 rule 5 | previous disabled by narrowing | contiguous, anchor near an unavailable date | previous or next is disabled when the narrowed bound leaves the neighbouring window empty | 3 | `RANGE-CALENDAR-107 the narrowed bounds disable paging` |
| 108 | 5.1 | error wiring | committed range with an unavailable endpoint and an `error` part with text | `hidden` removed, id generated and removed at destroy, cells `aria-invalid` and `aria-describedby` the error | 3 | `RANGE-CALENDAR-108 an invalid committed range shows the error part` |
| 108 | 5.1 | becoming valid | `update` fixing the availability | the error part hides again, tokens removed | 3 | `RANGE-CALENDAR-108 the error clears when the range becomes valid` |
| 108 | 5.3 rule 7 | invalid during a session | an invalid committed range, then a new selection | no cell is invalid while an anchor exists; the root token follows the option only | 3 | `RANGE-CALENDAR-108 invalid cells are not shown during a new selection` |
| 108 | 5.3 rule 2 | no boundary drag when invalid | an invalid committed range; press its boundary | a new selection starts instead of moving the boundary | 3 | `RANGE-CALENDAR-108 an invalid range's boundary starts a new selection` |
| 109 | 5.8 | daylight saving | zoned values across 8 March in New York | the range includes the 8th; emitted values keep their times and zones | 3 | `RANGE-CALENDAR-109 a range across a daylight saving change keeps its end times` |
| 109 | 5.8 | calendar systems | `locale: 'he-IL'` and `locale: 'ja-JP-u-ca-japanese'` | the highlight, endpoints and the emitted ISO values are correct; committed values are not rewritten | 3 | `RANGE-CALENDAR-109 ranges work in non-Gregorian display calendars` |
| 109 | 5.8 | time zone sources | the `timeZone` option, a zoned start value, neither | the descriptor's `timeZone` is the option, the value's zone, the browser's | 3 | `RANGE-CALENDAR-109 the time zone comes from the option, the value or the browser` |
| 109 | 5.8 | leap day and month ends | 28 February to 1 March 2028, and 29 February 2028 | the leap day is a normal selectable date; ranges across it are correct | 3 | `RANGE-CALENDAR-109 a range may include a leap day` |
| 110 | 3.2 | readouts | element and handle | `value`, `focusedValue`, `anchorValue`, `highlightedRange` and `view` agree with the DOM; they are null before ready; assigning throws | 3 | `RANGE-CALENDAR-110 the readouts agree with the projections` |
| 110 | 3.2 | `focus()` | before and after the first render | as the calendar's | 3 | `RANGE-CALENDAR-110 focus() waits for a rendered cell` |
| 110 | 3.1 | direct callbacks | `onValueRequest` returns `false`, `undefined`, `true`; `onFocusRequest`; `onValueChange` | `false` refuses; the others commit | 3 | `RANGE-CALENDAR-110 the direct callbacks follow the request protocol` |
| 111 ×3 | 5.7 | ported strings | `de-DE`, `ja-JP`, `ar-EG` | the range description, the endpoint label prefix and the two prompts use that locale's source strings | 3 | `RANGE-CALENDAR-111 source strings for <de-DE\|ja-JP\|ar-EG>` (generated, 3) |
| 111 | 5.7 | fallback | `locale: 'xx-YY'` | English strings | 3 | `RANGE-CALENDAR-111 an unknown locale falls back to English strings` |
| 112 | 3.1 | availability throws | `isDateUnavailable` throws for one date | reported once; the date is unavailable; selection continues | 3 | `RANGE-CALENDAR-112 a throwing availability callback fails closed` |
| 112 | 3.3 | request listener throws | a `ui-value-request` listener throws; a `ui-focus-request` listener throws | the step completes; state is consistent; the next action works | 3 | `RANGE-CALENDAR-112 a throwing listener does not corrupt a selection` |
| 112 | 3.3 | reentrant `update` | a `ui-focus-request` listener calls `update` | applied after the step; no loop | 3 | `RANGE-CALENDAR-112 a reentrant update is applied after the current step` |
| 113 | brief 014, shared 11 | seeded model-generated sequence | a seeded 80-step walk over presses, drags, keys, Escape, paging, policy triggers, controlled refusals, `update` of options and value, and reconnects; seed in the title | after every step: at most one tab stop and it is rendered and enabled; `aria-selected` cells equal the highlight; `data-ui-range` appears exactly on selected highlight cells with one `start` and one `end` (or one `single`); `anchorValue` null iff resting; the anchor never survives a host range replacement; request counts equal completed actions; the accepted value equals the last accepted request | 3 | `RANGE-CALENDAR-113 a seeded random sequence keeps the range invariants (seed 20260301)` |
| 113 | same | second seed | seed 20261130 | the same invariants | 3 | `RANGE-CALENDAR-113 a seeded random sequence keeps the range invariants (seed 20261130)` |

### Counts

The matrix has **189 named cases**, each with a unique title that starts with its requirement ID: RANGE-CALENDAR-001 (20), 002 (17), 003 (10), 004 (10), 005 (10), 006 (7), 007 (8), 008 (6), 009 (8), 010 (8), 011 (10), 012 (9), 013 (7), 014 (2); then 101 (4), 102 (6), 103 (6), 104 (5), 105 (6), 106 (6), 107 (4), 108 (4), 109 (4), 110 (3), 111 (4), 112 (3), 113 (2). Generated families (marked `×N`) are counted per generated case. Every row runs in all three engines. The ID-011 "submitted value" row is a recorded not-applicable disposition, not a case, and is not counted.

Rows that are simulations or partial evidence, labelled in their titles or setups: the `pointercancel` case in 006, the zero-sized pointer, the pointer-capture release and the context-menu case in 104, and every touch and pen case in 105 are dispatched events (protocol evidence only, not touch input or an OS-cancelled pointer); no row claims screen-reader, physical touch, appearance or virtual-keyboard evidence (11.3, E-1 to E-6).

New requirement IDs and their rationale: 101 Escape cancels a selection (source `useCalendarGrid`); 102 direct-attachment misuse and option validation; 103 announcements and prompts; 104 pointer details and engine assumptions; 105 touch and pen protocol (simulated); 106 keyboard details; 107 window, paging and the narrowed bounds; 108 invalid ranges and the error part; 109 time zone, daylight saving and calendar systems; 110 element and handle surface; 111 ported strings; 112 host callback failures and reentrancy; 113 seeded model-generated sequences.

## 10. Assignment boundary

- Allowed paths (assignment): `packages/design-system/src/behaviours/range-calendar/`, `packages/design-system/src/elements/range-calendar.ts`, `packages/design-system/tests/browser/range-calendar.spec.js`, `packages/design-system/docs/components/range-calendar.md`, this contract, `packages/design-system/docs/implementation/reports/range-calendar.json`. Forbidden: everything listed in the assignment, **including `src/behaviours/calendar/`** (the reason for RC-01).
- Files planned: `src/behaviours/range-calendar/index.ts` (`attachRangeCalendar`, `RangeCalendarHandle`, the composition, the listeners, the public types), `options.ts` (range option normalisation and validation; calls the calendar's `normaliseCalendarOptions` for the shared fields), `machine.ts` (the `range` and `pointer` machines, 6.1 and 6.2), `model.ts` (pure: `makeRange`, `select`, the contiguity bounds `nextUnavailableDate`, `convertValue`, the overlay builder, `sameRange`; ported from the pinned source with attribution; reuses `constrainValue`, `previousAvailableDate`, `alignCenter` and the strings exported by the calendar), `src/elements/range-calendar.ts` (the adapter).
- Element adapter: `family = 'range-calendar'`; `partsComplete()` is "at least one owned `grid` part"; `structure()` returns `[]`; `static attributeOptions` as 3.1; `static observedSubtreeAttributes = ['lang', 'dir']`; `eventOptions()` returns `onValueRequest` and `onFocusRequest` (`(request) => emit(this, name, request)`, returning its boolean so `preventDefault()` refuses), `onValueChange` and `onViewChange` (`void emit(...)`); `preserve(handle, options)` returns `{defaultValue: handle.value, defaultFocusedValue: handle.focusedValue}` for the channels that are uncontrolled (the anchor is not preserved); readout getters `view`, `value`, `focusedValue`, `anchorValue`, `highlightedRange`; `focus()` forwards to the handle.
- The element module imports `attachRangeCalendar` only and registers nothing but `ui-range-calendar`. The behaviour module imports `behaviours/calendar` (`attachCalendar` and the exports of 12.1), `internal/controller` (`lifetime`), `internal/machine`, `internal/events`, `internal/modality`, `internal/navigation` (`directionOf`), `internal/date`, `internal/scope`. It has no top-level `window`, `document` or `HTMLElement`.
- Test file: `packages/design-system/tests/browser/range-calendar.spec.js`. Port **43235**. Entry `/build/elements/range-calendar.js`; tags `['ui-range-calendar']`; `styleOwnership: []`; `controlledClock: true`; `contextOptions: {locale: 'en-US', timezoneId: 'America/New_York'}`; `verifyReleased: expectReleased`.
- Commands (from `packages/design-system`, per conventions section 10): `npm run build:browser`; `KEEL_TEST_PORT=43235 KEEL_TEST_OUTPUT=test-results/range-calendar npx playwright test -c playwright.config.js tests/browser/range-calendar.spec.js --workers=1 --project=chromium`; the same without `--project` (all three engines, one worker); `npx tsc -p tsconfig.json --noEmit`; `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/range-calendar src/elements/range-calendar.ts tests/browser/range-calendar.spec.js`.
- Browser projects: chromium, firefox, webkit.
- Documentation output: `docs/components/range-calendar.md` (the three ways to use it, the controlled and uncontrolled range, the session and its commit policies, the render protocol by reference to the calendar document, options, events and their order, the keyboard and pointer maps, announcements, differences from React Aria, the reuse promise for the date range picker).
- **Blocked** on RC-01 (the calendar range surface). Implementation cannot begin until the orchestrator has either added it or chosen the fallback.

## 11. Differences, proposals and issues

### 11.1 Source differences

| ID | Difference | Reason | Affected |
| --- | --- | --- | --- |
| SD-R1 | `onChange` and `onFocusChange` become the cancelable request protocol (`ui-value-request`, `ui-focus-request`) plus, for uncontrolled commits only, `ui-value-change`; the `clear` policy proposes `null` | shared rules section 7; a controlled host accepts by assigning the next snapshot | 001, 002, 005, 011 |
| SD-R2 | The anchor and preview are never emitted and a refused or unanswered controlled request ends the session | the draft must not become authoritative (brief) | 005, 011 |
| SD-R3 | `data-ui-range` is on selected cells only, with `middle` and `single`; the source flags `isSelectionStart` and `isSelectionEnd` on any cell with that date (disabled outside-month duplicates included) | one projection per date, RC-07 | 007 |
| SD-R4 | The context menu is blocked only during a touch or pen gesture; the source blocks it on every date button | RC-05, consistent with calendar SD-11 | 104 |
| SD-R5 | A `commitBehavior` trigger that finds no proposable date ends the session; the source leaves the anchor set. `readOnly` or `disabled` becoming true ends the session; the source keeps the anchor | RC-06: no stranded preview | 002, 004 |
| SD-R6 | The derived `selectionAlignment` is evaluated at attach and at each `update`; the source evaluates it on every render | no render loop | 107 |
| SD-R7 | The range prompts are `aria-description` on the focused selectable date; the source writes a hidden node and `aria-describedby`, and only while DOM focus is on the cell | D-005, D-030 | 103 |
| SD-R8 | Pen is treated as mouse; the source gives pen no press-start branch | defect | 104 |
| SD-R9 | Leaving the cell of an armed touch press abandons the press without re-arming on re-entry | simplification of the source's press restart; a scroll is far more likely | 104 |
| SD-R10 | The blur policy is confirmed in the next task, dismissed when the blurred element was removed, focus returned, or the pointer went down on a button inside the root | the source's immediate rule commits on WebKit button presses and on a render that removes the focused cell | 002 |
| SD-R11 | The document `pointerup`, `pointercancel` and `touchmove` listeners exist only while a gesture or session does; the source keeps them for the component's life | resource hygiene (shared rules 5) | 006, 012 |
| SD-R12 | `isDragging` and the anchor have no public selector or setter; `anchorValue` and `highlightedRange` are read-only readouts | the audit says state members imply no root selectors | 110 |
| SD-R13 | The calendar's differences SD-1 to SD-21 apply (single `value` mapping excluded) | inherited through the composed attachment | all |

All of SD-R1 to SD-R13 are orchestrator-classifiable compatibility differences; none is user-approved.

### 11.2 Proposals (not approved until the orchestrator decides)

| ID | Proposal | Why | Cases |
| --- | --- | --- | --- |
| P-R1 | The calendar range surface of RC-01 (section 12.1) | reuse without a fork | all |
| P-R2 | `data-ui-range` on selected cells only (RC-07) | one projection per date | 007 |
| P-R3 | `aria-description` prompts (RC-08) | no injected nodes | 103 |
| P-R4 | Session invalidation rules (RC-06) and the blur confirmation (SD-R10) | no stranded or spurious commits | 002, 004, 005 |
| P-R5 | Hover while choosing is a focus request (RC-09) | the host can veto the preview | 001, 011 |
| P-R6 | `anchorValue` and `highlightedRange` readouts | hosts and the date range picker observe the draft | 110 |

### 11.3 Recorded smaller points and evidence gaps

- D-1: `ui-value-change` is for uncontrolled commits only, so a controlled host that wants every change listens to its own accepted state (as the calendar).
- D-2: a touch quick tap starts a selection on release; completing needs a second tap (source).
- D-3: the committed-range validity check calls `isDateUnavailable(date, null)` for the two endpoints only.
- D-4: when the anchor's own date is disabled or unavailable by a later `update`, the anchor stays and `select` applies at completion (source).
- E-1 (evidence gap): no real touch, pen, OS-cancelled pointer, long-press, screen reader or virtual keyboard evidence; touch, pen and `pointercancel` cases are dispatched events labelled in their titles and setups, and are protocol evidence only. The touch-drag scroll guard is not proved on a real scrolling surface.
- E-2 (evidence gap): appearance, focus rings and hit-target size are not tested (unstyled boundary).
- E-3 (evidence gap): the strings are the calendar's ported strings; three locales are asserted in the browser plus the English fallback.
- E-4 (evidence gap): calendar-system coverage is representative (Gregorian, Hebrew, Japanese), not exhaustive.
- E-5 (evidence gap): bfcache and session-history restoration are not exercised.
- E-6 (evidence gap): the WebKit button-press blur (A-3) is asserted by observation in the one engine that shows it; the other engines assert the same outcome through the focus-moves-to-button path.

### 11.4 Contract issues for the orchestrator

- **CI-R1 (decision).** RC-01 is the blocking issue (sections 0 and 12.1).
- **CI-R2 (informational).** The calendar's `ViewReason` has no value for an overlay-only republish; `navigate` is reused. A host cannot tell a selection republish from a navigation republish, which it should not need to (no revision is issued).
- **CI-R3 (informational).** `attachRangeCalendar` and `attachCalendar` both write `data-ui-root` (RC-02). If other composed roots (the date pickers) will do the same, `lifetime` could take an optional "secondary" flag so only the first attachment writes the attribute.
- **CI-R4 (informational).** A shared `RANGE_REASONS` or `OUTSIDE_REASONS` export would let the date range picker and the range calendar agree on `blur` and `outside-release` (RC-03).
- **CI-R5 (informational).** The calendar's CI-4 (the base observes attributes the controller writes) applies to the new `data-ui-range` and `aria-description` writes made in event listeners: one extra idempotent refresh, no loop.
- **CI-R6 (calendar proposal).** The calendar spec should gain cases for the new surface so a later calendar change cannot break its dependants: `setOverlay` does not bump the epoch, `moveFocus` raises one request, `onFocusChange` fires once per accepted change after projection, overlay bounds narrow the cells and previous/next, and `externalSelection` raises no value request.

### 11.5 Approval

Set `contract-ready` only after the orchestrator has resolved RC-01 to RC-09, decided P-R1 to P-R6, classified SD-R1 to SD-R13 and hashed the final text. Until then no implementation or test code exists for this family.

## 12. Reusable surface and the calendar requirements

### 12.1 What RC-01 asks the calendar to add (exact interface)

All additions are optional and absent by default. With none of them used, `attachCalendar` behaves exactly as at revision 2 and no existing calendar case changes. Names below are what this contract assumes; the orchestrator may rename them if the shape is kept.

```ts
// exported from behaviours/calendar
export interface CalendarRange { readonly start: string; readonly end: string }   // ISO, Gregorian, inclusive, start <= end

export interface CalendarOverlay {
  /** The dates painted as selected: the committed range while resting, or the anchor-to-focus preview while choosing. */
  readonly highlight: CalendarRange | null;
  /** The accepted range. Drives the endpoint label prefix, the selection description and the `empty` token. */
  readonly committed: CalendarRange | null;
  /** The anchor's ISO date while choosing; suppresses the endpoint label prefix and the selection description. */
  readonly anchor: string | null;
  /** Contributes to the effective invalid flag (root token, error part). */
  readonly invalid: boolean;
  /** Cells inside it are invalid, and stay selected when they are not disabled (calendar D-059). */
  readonly invalidRange: CalendarRange | null;
  /** Narrowing of the effective bounds: the tighter of these and options.minValue / maxValue applies everywhere the calendar reads min and max. */
  readonly min: string | null;
  readonly max: string | null;
  /** Replaces options.isDateUnavailable while the overlay is set (memoised and fail-closed like the option). */
  readonly isDateUnavailable: ((date: CalendarDate) => boolean) | null;
  /** The prompt kind written as `aria-description` on the focused selectable date. */
  readonly prompt: 'start' | 'finish' | null;
}

export interface CalendarOptions {
  // existing fields unchanged, plus (direct attachment only; not attributes):
  /** The caller owns selection. `value` and `defaultValue` must be `undefined`; `selectionMode` must be `'single'`; a date activation raises no value request and commits nothing (focus requests are unchanged); no `aria-multiselectable`. */
  externalSelection?: boolean;
  overlay?: CalendarOverlay | null;                      // part of the complete snapshot: omitted = null
  onFocusChange?: (change: FocusChange) => void;
}
export interface FocusChange { value: CalendarDate; iso: string; reason: FocusReason | 'options' | 'refresh'; visibleStart: string }

export interface CalendarHandle {
  // existing members unchanged, plus:
  /** Replace the overlay without incrementing the epoch and without any request event. Republishes the descriptor state, projects and announces per overlay. A call after destroy is ignored. */
  setOverlay(overlay: CalendarOverlay | null): void;
  /** Ask for focus to move to a date through the ordinary request protocol: one `ui-focus-request`/`onFocusRequest` with the given reason when the date is enabled and differs from the accepted focused date; commit, window and DOM focus follow as for a press. */
  moveFocus(iso: string, reason: 'keyboard' | 'pointer' | 'touch' | 'pen' | 'virtual', originalEvent?: Event): void;
}

// descriptor additions (non-structural; never in the signature):
// CalendarView.selection?: { anchor: string | null; highlight: CalendarRange | null; committed: CalendarRange | null }
// CalendarCellView.range?: 'start' | 'middle' | 'end' | 'single'   (only with an overlay, only on selected cells inside overlay.highlight; equal ends are 'single')
// CalendarCellView.prompt?: string                                  (the localised prompt, only on the descriptor's focused cell)
```

Behaviour the calendar must provide when an overlay is set (all pure in `model.ts`'s `build(core)` and in `dom.ts`'s `projectCells`):

1. `selected` = inside `highlight` and selectable (neither disabled nor unavailable), or inside `invalidRange` and not disabled. `invalid` per cell = inside `invalidRange`. Root `invalid` = `options.invalid || overlay.invalid`. `empty` = `committed === null`.
2. The label prefix `"<selectedRangeDescription>, "` (or the `selectedDateDescription` message for equal ends) goes on the committed start and end while `anchor` is null; the existing `dateSelected`, `todayDate`, `todayDateSelected`, `minimumDate`, `maximumDate` rules apply on top.
3. The selection description (announcement and label source) is the range message when `anchor` is null and `committed` is set, otherwise empty; announced and cleared as the single-date message.
4. Effective minimum, maximum and availability come from the overlay wherever the calendar reads them: cell `disabled`/`unavailable`, `previous.available`, `next.available`, key and page targets, window constraint, the `minimumDate`/`maximumDate` labels.
5. `range` is computed per cell as in the type above; `projectCells` writes `data-ui-range` through `projectExtension` and `aria-description` through `life.attr` (both `null` when absent).
6. `onFocusChange` runs as an effect after the step that changed the accepted focused date or the visible window start (uncontrolled commit, accepted controlled update, constraint or calendar conversion on `update`/`refresh`), after projection, once per step, never during `INIT`.
7. Control mode, `selectionMode` and `generateParts` remain fixed per attachment; `externalSelection` is fixed too.

Proposed calendar cases to prove it (CI-R6): CALENDAR-114 overlay projection and labels; 115 `setOverlay` does not bump the epoch and issues no request; 116 `moveFocus` one request per call and none for the same date; 117 `onFocusChange` ordering and count; 118 overlay bounds narrow cells, paging and labels; 119 `externalSelection` raises no value request and rejects `value`.

### 12.2 What this family reuses unchanged

The part vocabulary, the structure and invalid-input rules, the view descriptor, revision rule and acknowledgement protocol, the first-view task, the per-root revision high-water mark, the focus model and recovery, previous and next through the Button controller, pickers, the host error part and naming, locale, calendar system and zone handling, the announcer and the strings. The range family does not copy, wrap or re-implement any of them.

### 12.3 What a dependant (the date range picker) may rely on

Promised stable once frozen: `attachRangeCalendar` and `RangeCalendarHandle` (including `anchorValue`, `highlightedRange` and `view().view.selection`), `RangeValueRequest`, `RangeValueChange` and `RangeReason`, the session rules of 5.3 (so a popup can rely on Escape propagating and on `commitBehavior` triggers), the `data-ui-range` projection, and the destroy-order guarantee (RC-02). A picker composes the range calendar inside its popover through `attachRangeCalendar` and observes `ui-value-request`, `ui-value-change` and `ui-focus-request`; its own open and close requests stay on the popover contract. A dependant must not write cell attributes from the host side, attach a second calendar behaviour to the same root, or focus a cell that is not in an acknowledged render.

## 13. Status

Draft for review. `contract-ready` is not set. After the orchestrator resolves RC-01 (and the rest of section 0), the proposals in 11.2 and the classifications in 11.1, I will implement against the frozen text and produce the spec, the documentation and the report.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 1877b87. These amendments override anything above that conflicts with them.

- **A-1 (RC-01).** Approved as calendar contract revision 3 (decision D-062). Your allowed paths now include `src/behaviours/calendar/`, `tests/browser/calendar.spec.js` and `docs/components/calendar.md`. Implement the section 12.1 surface there first, strictly additive and default-off; all existing CALENDAR cases must pass unmodified in three engines before you build range-calendar on it; add CALENDAR-114 to 119. Commit the calendar extension separately from the range-calendar family.
- **A-2.** RC-02 to RC-09 are approved as written.
- **A-3.** SD-R1 to SD-R13 are recorded orchestrator-classified compatibility differences, not user-approved deviations.
- **A-4.** Measure the A-1 to A-6 engine facts first; if one fails, return a contract issue before implementing the affected rows. Use `pointerPress`/`pointerPressAt` (D-047; `release: false` for drags) and the controlled clock.
- **A-5.** Before implementing: delete your untracked draft, merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Recorded at integration of `8314798` (calendar overlay `d1d54cb`), after reviewing the worker's implementation notes. Each is accepted because the observable behaviour matches the source or a settled decision.

- **A-R2-1 (IMP-1).** A press on a read-only or unselectable date is not forwarded to the range owner. The calendar's own click path raises the single focus request, so the observable result is unchanged.
- **A-R2-2 (IMP-2).** Modified Enter and Space are filtered using the modifier state remembered at `keydown`, because Firefox reports no modifier flags on the click the key synthesises.
- **A-R2-3 (IMP-3).** Hover while an anchor exists is a focus request (RC-09). Completing a range by pointer raises a further focus request only when the released date differs from the focused date; section 3.3's "then a focus request" is read that way.
- **A-R2-4 (IMP-4, D-038).** A refused element update keeps the element ready with its last accepted snapshot and throws to the setter. The contract row that said it stays unready is superseded by D-038.
- **A-R2-5 (IMP-5).** The pointer-capture case uses real mouse input instead of a simulation; that is stronger evidence than the row required.
- **A-R2-6 (RCI-1, source behaviour).** A stationary pointer over the grid hovers whichever date a render puts under it, which is a focus request while an anchor exists. Cases that page the grid move the pointer away first.
- **A-R2-7 (RCI-2).** The range-calendar lifetime writes `data-ui-root="range-calendar"` over the calendar's marker on the shared root and restores it on destroy (RANGE-CALENDAR-013). Button attachments inside the grid carry `data-ui-root` together with `data-ui-part`, so a nested-root query for families uses `ui-calendar, ui-range-calendar, [data-ui-root]:not([data-ui-part])`.
- **A-R2-8 (counts).** RANGE-CALENDAR-109 is one case per calendar system (Hebrew and Japanese), so the suite has 190 cases against the matrix's 189 rows. The 011 "submitted value" row is not applicable: a range calendar has no form value.
- **A-R2-9 (evidence boundary).** Touch, pen, `pointercancel` and a zero-sized pointer are dispatched events, labelled in their cases: protocol evidence only. The WebKit button-press blur assumption (A-3) did not reproduce in isolation; the rule stays and its cases pass in WebKit.
