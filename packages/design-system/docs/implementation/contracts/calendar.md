# Calendar family contract

Status: **DRAFT, revision 1, not frozen.** Drafted by the `calendar` worker (attempt `calendar-1`) from the brief, the exact source slice, the conventions and the pinned Adobe source. The orchestrator reviews, amends, hashes and freezes it before any implementation. Anything marked **Proposal**, **Issue** or **Assumed** is not approved until the orchestrator says so; the worker cannot approve its own omissions. No implementation or test code exists for this family yet.

## 0. Decisions needed from the orchestrator

Each item says what the draft assumes, why, and what changes if you decide otherwise. Items are ordered by how much of the contract depends on them. The first three shape everything else.

| ID | Decision | Draft assumption (recommended) | If rejected |
| --- | --- | --- | --- |
| CA-01 | **What the host renders and what the controller projects (the revision rule).** | The view descriptor carries every cell's metadata, but a new **revision** is issued (and `ui-view-change` fires) only when the *rendered structure* changes: which grids, weeks and cells exist, their keys and text, weekday headers, picker options. Per-cell state (selected, unavailable, disabled, today, invalid, focus tab stop, labels) and prev/next availability never bump the revision: the **controller** projects them onto the nodes the host rendered. One writer per attribute. | If every flag change must be rendered by the host, each selection or arrow-key move needs a host round trip and an acknowledgement before focus can move; the host would own `aria-selected` and `tabindex`, and the single tab stop could no longer be guaranteed by the controller. |
| CA-02 | **First descriptor is delivered in a later task, and the descriptor can be pulled.** | The initial `ui-view-change` (reason `attach`) is emitted one task after attachment, and `handle.view()` / `element.view` returns the current `{view, revision, reason}` at any time. | `UiElement.refresh()` ignores a call made before `attachController` returned (the handle is not yet assigned), so a host that acknowledges inside a synchronous first event would silently lose the acknowledgement and the calendar would wait forever. A pull API is also what a late-registered listener needs. Synchronous emission is unsafe without a base change. |
| CA-03 | **Generated-parts renderer for HTML-only consumers (proposal P-1).** | Yes, shipped as a **separate, opt-in, separately documented renderer** (`src/behaviours/calendar/renderer.ts`) switched on by the option `generateParts` / attribute `generate-parts`. Off by default: the default controller never creates a node. | Without it a `<ui-calendar>` cannot show a grid without hand-written JavaScript, which breaks the "HTML-only consumer" use that the button family already solved the same way. Rejecting P-1 removes CALENDAR-107 and `generateParts`; nothing else changes. |
| CA-04 | **Where the reusable model, view types and strings live.** | `src/behaviours/calendar/model.ts` (pure, DOM-free date arithmetic, alignment, navigation, view builder, ported from the pinned source) and `strings.ts` (source strings for the 34 shipped locales) are part of this family and exported from `behaviours/calendar` for `range-calendar` and the date pickers. | If they must be orchestrator-owned shared capabilities, move them to `src/internal/calendar-model.ts` and `calendar-strings.ts` (the way colour and drag-and-drop were handled) before `range-calendar` starts. Nothing in this family's behaviour depends on the location. |
| CA-05 | **`data-ui-outside` covers outside-visible-range too; no registry additions.** | Cells use the existing extensions `data-ui-outside="true"` (outside the grid's month **or** outside the visible range) and `data-ui-unavailable="true"`, plus the common tokens `selected`, `current`, `disabled`, `invalid`. The descriptor keeps `outsideMonth` and `outsideVisibleRange` as two booleans for hosts. | A distinct `data-ui-outside-range` (or a second value on `data-ui-outside`) would be a registry change; only the case "visible duration of days that is not a multiple of seven" distinguishes the two. |
| CA-06 | **Strict empty values.** | `focusedValue: null` and a `null` `value` in multiple mode are rejected with `TypeError` (the source treats a null `focusedValue` as uncontrolled and has no null for multiple). Single `value: null` is a controlled empty value. | Accepting `focusedValue: null` as "uncontrolled" would break the rule that `undefined` alone selects uncontrolled mode. |
| CA-07 | **No form participation.** | The source calendar has no `name`, `form` or submission; FormData is not applicable. Date pickers own submission. CALENDAR-014's "submitted value" clause is replaced by the readable value and the projected selection. | If a standalone calendar must submit, add an optional `[data-ui-part="input"]` hidden input for single mode only (the controller writes its value; no node creation). I recommend against it now. |
| CA-08 | **Disabled dates are natively disabled, unavailable dates are not.** | A disabled date's button gets the native `disabled` attribute (not focusable, no click); an unavailable date's button stays focusable with `aria-disabled="true"`. Item tokens live on the `<td>` cell part, ARIA selection state on the same `<td>`, labels and focus state on the inner `<button>`. | Using `aria-disabled` plus `tabindex` alone would leave mouse focus on disabled dates (source: not focusable). |
| CA-09 | **Default accessible names.** | The previous, next and picker parts get a localised `aria-label` only when they have no name source (`aria-label`, `aria-labelledby`, an associated `<label>` for selects, or non-empty text content). A host name always wins and is rechecked at refresh. | The host would have to supply and localise every name. |
| CA-10 | **Native click is the activation authority for dates.** | One delegated `click` listener selects; Enter and Space activate through the native button; `mousedown` default is prevented on date buttons so pointer focus is uniform across engines; a held Enter activates once (source `allowRepeats` repeats). `pressed` is not projected (use `:active`). | Per-cell press handles would be recreated at every render. |
| CA-11 | **Revision numbers never repeat for one root element.** | A `WeakMap` keyed by the root records the high-water mark, so a reconnect continues numbering and a stale acknowledgement from the previous attachment cannot match. First attachment starts at 1. | Revisions restarting at 1 would let a late acknowledgement from before a disconnect acknowledge the new render. |
| CA-12 | **`visibleDuration` takes exactly one of `years`, `months`, `weeks`, `days`**, each a positive integer; months and years derive one grid per month (so the host supplies that many `grid` parts). | Mixed durations are meaningless in the source's own alignment code. | Mixed keys would need defined behaviour. |
| CA-13 | **`locale` and `timeZone` are Keel options (K19, K20).** | `locale` defaults to `localeOf(root)`, `timeZone` to the first value's zone or the browser's. Both have attributes. Ancestor `lang` changes are noticed at the next `refresh()`; `lang` and `dir` on the root or its descendants are observed. | The source reads locale from a React provider, which has no DOM counterpart. |
| CA-14 | **The page start is carried as intent for controlled focus.** | When a page move is requested (previous, next, Page keys with `pageBehavior: 'single'`), the controller remembers `{date, start}`; if the accepted `focusedValue` equals that date the remembered window start is used. Window and focus never disagree, in either mode. | Controlled calendars would page differently from uncontrolled ones. |

None of this family's behaviour requires a new event name (`ui-value-request`, `ui-value-change`, `ui-focus-request`, `ui-view-change` all exist), a new state token or extension attribute, or a change to a shared file. Section 11.4 lists six informational contract issues (CI-1 to CI-6); none blocks implementation and none asks for a shared-file edit.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `calendar`, Calendar |
| Owned parts | `Calendar`, `CalendarGrid`, `CalendarGridHeader`, `CalendarGridBody`, `CalendarHeaderCell`, `CalendarCell`, `CalendarHeading`, `CalendarMonthPicker`, `CalendarYearPicker` |
| Element tag | `ui-calendar` (the only custom element in this family) |
| Contract revision / hash | revision 1 / not hashed (`assignments-calendar.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md` revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/calendar.md`, sha256 `69e163150cb2172b9c65ee00f1074a297204f40ca211253e9cbba169b8e62bb4` |
| Repository base commit | `0a84c908a567594bb403ae0d89b055874411de14` (branch `comp/calendar`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1) |
| Source slice | `packages/design-system/docs/implementation/slices/calendar.json` (105 records, 1229 distinct member rows; the records that belong to other families are listed in 4.7) |
| Dependencies | `button` (integrated at the base commit; contract `contracts/button.md`, consumer doc `docs/components/button.md`) |
| Capabilities | K05 keyboard navigation, K07 value channels, K08 stable identity, K09 selection policy, K19 locale, K20 date model, K29 state projection |
| Date library | `@internationalized/date` 3.12.4 through `src/internal/date.ts` (decision D-007); values cross the DOM boundary as ISO 8601 strings, which are always Gregorian (`CalendarDate.toString()`), whatever the display calendar |

### Source symbols and links (all at the pinned commit)

Behaviour was read from these files, not inferred from declarations:

- [Calendar.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Calendar.tsx): `Calendar` renders a `role="application"` group, a visually hidden `<h2>` carrying the label, `HeadingContext` (`aria-hidden`, level 2, children = the visible range title), `ButtonContext` slots `previous`/`next`, `TextContext` slot `errorMessage`, and a visually hidden next button after the grids. `CalendarGrid` takes `offset` and `weekdayStyle` (default `narrow`), renders header and body with the render-function shortcut. `CalendarGridBody` renders `weeksInMonth` rows of `getDatesInWeek` (a `null` date becomes an empty `<td>`). `CalendarCell` renders `<td role="gridcell">` around a `<div role="button">`; `isOutsideMonth` is false when the visible duration is in days or weeks. `CalendarHeading`, `CalendarMonthPicker` and `CalendarYearPicker` are thin wrappers over their hooks.
- [useCalendarState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/calendar/useCalendarState.ts) and [utils.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/calendar/utils.ts): the value, focus and window model, `alignStart/Center/End`, `constrainStart`, `constrainValue`, `previousAvailableDate`, `normalizeValue` (emit in the original calendar and preserve time), the paging and section moves, `getDatesInWeek`, `getWeeksInMonth`, `isCellDisabled` (disabled, outside the visible range, or outside min/max), `isCellUnavailable`, `isSelected` (false for disabled and unavailable dates).
- [useCalendarBase.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarBase.ts), [useCalendar.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendar.ts): the visible range announcement (only when focus is not in the grid), the selected date announcement (polite, 4000 ms), the previous/next buttons (`aria-label` from strings; disabled by range validity; focus moves to the body if the focused button becomes disabled), the root `aria-label` composition.
- [useCalendarGrid.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarGrid.ts): `role="grid"`, `aria-readonly`, `aria-disabled`, `aria-multiselectable`, `aria-label` = label plus visible range, `aria-hidden` header, key map (Home/End, Page keys with Shift, arrows with RTL, Enter, Space), weekday names.
- [useCalendarCell.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarCell.ts): cell label ("Today, ... selected", first and last available date), selectability, invalid state, press behaviour (`preventFocusOnPress`, select on press end for single and multiple), roving `tabIndex`, focus effect, formatted day.
- [useCalendarHeading.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarHeading.ts), [useCalendarMonthPicker.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarMonthPicker.ts), [useCalendarYearPicker.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarYearPicker.ts): heading text, the month items (months in the focused year, calendar-aware) and the year items (a window of `visibleYears`, default 20, constrained by min and max; the id is the list index because eras can change within a window).
- [utils.ts (react-aria)](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/utils.ts) and the string files under `packages/react-aria/intl/calendar/` (34 locales): the selected-date and visible-range descriptions and the strings `previous`, `next`, `todayDate`, `todayDateSelected`, `dateSelected`, `minimumDate`, `maximumDate`, `selectedDateDescription`, `dateRange`.
- Audit sections: "Date model", "Calendar", "RangeCalendar" (for the reuse promise in section 12), "Shared contracts", "Control state projection register", "Hooks and platform contracts" (internationalisation).

### Implementation level

| Part or variant | Level (shared-rules section 2) |
| --- | --- |
| `Calendar` (the group), `CalendarGrid`, `CalendarGridHeader`, `CalendarGridBody`, `CalendarHeaderCell`, `CalendarCell` | 4 composite interaction over native `<table>`, `<thead>`, `<tbody>`, `<th>`, `<td>` and `<button>`. The host owns and renders the structure; the controller owns semantics, state and focus. |
| `CalendarHeading` | 3 native enhancement of a host heading element: the controller writes the heading text and `aria-hidden` |
| `CalendarMonthPicker`, `CalendarYearPicker` | 2 declarative composition over a native `<select>` whose options the host (or the opt-in renderer) renders; the controller writes `value`, `disabled` and a default name |
| previous and next buttons | 3: the integrated Button controller on a native `<button>` |
| Generated-parts renderer (proposal P-1) | 5 specialist renderer with its own documented ownership (section 5.7); opt-in |

## 2. Public anatomy

### 2.1 What exists

| Public part | Representation | Selector | Count per calendar |
| --- | --- | --- | --- |
| Calendar | element `ui-calendar`, or any connected element for direct attachment | `ui-calendar`, `attachCalendar(root)` | one root |
| Previous, next button | native `<button>` (the integrated Button controller is attached to it) | `[data-ui-part="previous"]`, `[data-ui-part="next"]` | zero or one each |
| Heading (CalendarHeading) | any heading element; the controller writes its text | `[data-ui-part="heading"]` | zero or more (rule 2 of 2.4) |
| Grid (CalendarGrid) | native `<table>` | `[data-ui-part="grid"]` | **one or more**, in document order; one per visible month grid |
| Grid header (CalendarGridHeader) | native `<thead>` inside its grid | `[data-ui-part="grid-header"]` | zero or one per grid |
| Header cell (CalendarHeaderCell) | native `<th>` rendered from `weekdays` | `[data-ui-part="header-cell"]` | host content; the controller does not query it |
| Grid body (CalendarGridBody) | native `<tbody>` inside its grid | `[data-ui-part="grid-body"]` | zero or one per grid |
| Cell (CalendarCell, outer) | native `<td>`; one per date | `[data-ui-part="cell"]` + `data-ui-key` | host-rendered |
| Date (CalendarCell, interactive) | native `<button type="button">` inside the cell | `[data-ui-part="date"]` | exactly one per cell |
| Month picker (CalendarMonthPicker) | native `<select>`; host or renderer supplies the `<option>`s | `[data-ui-part="month-picker"]` | zero or one |
| Year picker (CalendarYearPicker) | native `<select>` | `[data-ui-part="year-picker"]` | zero or one |
| Status | persistent, initially empty element (D-005) | `[data-ui-part="status"]` | zero or one |
| Error | any text container holding the host's error text | `[data-ui-part="error"]` | zero or one |

A `data-ui-part="cell"` is required to carry a non-empty, unique `data-ui-key`. The empty `<td>` placeholders that fill a week at the start or end of a calendar system carry no part marker and are ignored.

`Calendar`'s other source composition (the visually hidden `<h2>` carrying the label, and the visually hidden trailing next button for touch screen readers) is **host markup**: plain HTML the host may add. The controller never creates or queries it.

### 2.2 Enhanced markup

```html
<ui-calendar aria-label="Appointment date" default-value="2026-03-11">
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
  <p data-ui-part="error" hidden>Choose a weekday.</p>
  <div data-ui-part="status"></div>
</ui-calendar>
```

The grid header and body start empty. The host (or, with `generate-parts`, the renderer) fills them from the view descriptor (2.3). After a render the grid body holds, for each descriptor week, one `<tr>` and for each date one cell:

```html
<tbody data-ui-part="grid-body">
  <tr data-ui-key="2026-03-01:w2026-03-01">
    <td data-ui-part="cell" data-ui-key="2026-03-01:2026-03-11">
      <button type="button" tabindex="-1" data-ui-part="date">11</button>
    </td>
    …
```

The controller then writes the semantics (2.5 and section 5). A host **must** give the date buttons `tabindex="-1"`; until the render is acknowledged the controller has not yet taken ownership of the tab stop (rule 7 of 2.4).

### 2.3 The view descriptor and the render protocol

The calendar's grid is dynamic (month changes, week start, calendar systems, locale), so it is a **host-rendered view** (shared rules section 3). The controller never creates, moves or replaces a host node.

**Descriptor.** A deep-frozen, read-only plain object (types in section 3.1). Every date is its Gregorian ISO string; display numbers come from the display calendar. All keys are stable strings.

```ts
export interface CalendarView {
  readonly locale: string;                       // resolved BCP 47 tag
  readonly calendar: string;                     // display calendar identifier, e.g. 'gregory', 'hebrew', 'japanese'
  readonly timeZone: string;
  readonly direction: 'ltr' | 'rtl';
  readonly visibleStart: string;                 // ISO of the first date of the visible range
  readonly visibleEnd: string;                   // ISO of the last date of the visible range
  readonly title: string;                        // visible range title, e.g. "March – April 2026" (not the aria wording)
  readonly rangeDescription: string;            // the aria wording of the range, e.g. "March 2026 to April 2026"
  readonly previous: { readonly available: boolean; readonly label: string };
  readonly next: { readonly available: boolean; readonly label: string };
  readonly grids: readonly CalendarGridView[];
  readonly monthPicker: CalendarPickerView;      // always computed; used only by a host that has a month-picker part
  readonly yearPicker: CalendarPickerView;
  readonly focused: string;                      // ISO of the accepted focused date
  readonly focusedCell: string | null;           // key of the cell that is the single tab stop, or null if none is renderable
}
export interface CalendarGridView {
  readonly key: string;                          // `${ISO of the grid's first date}`; stable across paging
  readonly index: number;                        // 0-based offset (the grid part with this document-order index renders it)
  readonly start: string;                        // first date of the grid's own range (first day of its month, or the visible start)
  readonly end: string;                          // last date of the grid's own range
  readonly heading: string;                      // text for this grid's heading part (headingFormat applies)
  readonly weekdays: readonly { readonly key: string; readonly text: string; readonly long: string }[];  // 'sun'..'sat' keys; text per weekdayStyle
  readonly weeks: readonly { readonly key: string; readonly cells: readonly (CalendarCellView | null)[] }[];  // null = placeholder <td>
}
export interface CalendarCellView {
  readonly key: string;                          // `${grid.key}:${date}`  (the same date has a different key in each grid it appears in)
  readonly date: string;                         // ISO
  readonly day: number;                          // display-calendar day of month
  readonly text: string;                         // formatted day number (locale numerals)
  readonly label: string;                        // the aria-label the controller will write
  readonly outsideMonth: boolean;                // false for week and day durations
  readonly outsideVisibleRange: boolean;
  readonly disabled: boolean;                    // not focusable, not selectable
  readonly unavailable: boolean;                 // focusable, not selectable
  readonly selected: boolean;
  readonly invalid: boolean;
  readonly today: boolean;
  readonly focused: boolean;                     // the accepted focused date (true only for the in-month occurrence)
}
export interface CalendarPickerView {
  readonly label: string;                        // localised name of the control ("month", "year")
  readonly value: string;                        // id of the selected item
  readonly items: readonly { readonly id: string; readonly date: string; readonly text: string }[];
}
export interface ViewChange { view: CalendarView; revision: number; reason: ViewReason }
export type ViewReason = 'attach' | 'options' | 'refresh' | 'navigate' | 'page' | 'picker';
```

**Notification.** `ui-view-change` (registered, non-cancelable, bubbles, composed) is dispatched on the calendar host with detail `ViewChange`. Direct attachment uses the callback `onViewChange`. `revision` starts at 1, increases by exactly 1 for each *structural* change (rule below) and never repeats for one root element across attachments (CA-11). The detail is a snapshot: its per-cell flags are those at the moment of issue and may be stale a moment later; the DOM projections written by the controller are authoritative.

**What counts as a structural change** (the *render signature*): the locale, display calendar, time zone, direction; every grid's key, start, end; every week key; every cell's key, date, day, text, `outsideMonth`, `outsideVisibleRange`; every weekday key and text; each picker's label and item ids and texts; the previous and next labels. Everything else is *state* (selection, focus, disabled, unavailable, invalid, today, labels of cells, `available` flags, heading text, picker `value`) and is projected by the controller without a new revision.

**Acknowledgement.** The host renders the descriptor into its owned parts (plain JavaScript, example below) and then calls `refresh({viewRevision: revision})` on the handle or the element. Rules (state machine in 6.2):

1. Only the **current** revision is acknowledged. A smaller revision is an obsolete render and is ignored; a larger or unknown number is ignored.
2. `refresh()` with no argument reconciles ordinary DOM changes (parts, text, host attribute edits, a re-rendered cell with a known key) but **never** acknowledges.
3. Until the current revision is acknowledged the controller writes **no** cell projection, takes **no** tab stop and moves **no** DOM focus into the grids. It never references a cell it has not scanned in an acknowledged render.
4. A new structural change while one is pending supersedes it (revision + 1); the old render's acknowledgement is then obsolete.
5. Destroy, disconnect and reconnect discard a pending render; the next attachment issues a larger revision.

**Plain-JavaScript host rendering example** (the spec uses this function unchanged):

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
  button.tabIndex = -1;                       // the controller assigns the single tab stop after acknowledgement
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
    if (!table) return;                        // no grid part for this offset: nothing to render into
    const header = table.querySelector('[data-ui-part="grid-header"]');
    const row = document.createElement('tr');
    row.append(...grid.weekdays.map(weekday));
    header?.replaceChildren(row);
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

**Direct attachment** (no custom element):

```js
import { attachCalendar } from '@keel/design-system/behaviours/calendar';

const handle = attachCalendar(document.getElementById('cal'), {
  defaultValue: '2026-03-11',
  isDateUnavailable: (date) => date.compare(blackoutStart) >= 0 && date.compare(blackoutEnd) <= 0,
  onValueRequest({ value, reason }) { return confirmDate(value); },   // return false to refuse an uncontrolled commit
  onViewChange({ view, revision }) {
    render(document.getElementById('cal'), view);
    handle.refresh({ viewRevision: revision });                        // `handle` is assigned: the first call is deferred (CA-02)
  },
});
handle.update({ ...next });   // a complete snapshot
handle.focus();               // move DOM focus to the focused date once it is rendered
handle.destroy();             // idempotent
```

**Generated parts (proposal P-1).** `<ui-calendar generate-parts>` (or `generateParts: true`) renders descriptors into the `grid-header`, `grid-body`, `month-picker` and `year-picker` parts itself and acknowledges its own render. Section 5.7 documents what it creates and removes.

### 2.4 Structure rules and invalid input

| Input | Result |
| --- | --- |
| `attachCalendar` on a disconnected root, or on a root that already has a `calendar` attachment | throws `Error` (shared lifetime rule) |
| no owned `grid` part | `ui-calendar` stays waiting (`data-ui-ready="false"`, no error); `attachCalendar` throws |
| a `grid` part that is not a `<table>` | `attachCalendar` throws `TypeError`; `ui-calendar` reports it with `reportError` and stays `data-ui-ready="false"` until fixed |
| a second `previous`, `next`, `status`, `error`, `month-picker` or `year-picker` part; a second `grid-header` or `grid-body` inside one grid | throws `Error` naming the part; the element reports it and stays unready |
| `previous` or `next` that is not a native `<button>`; `month-picker` or `year-picker` that is not a `<select>` | throws `TypeError`; reported |
| `previous` or `next` already controlled by another Button attachment | throws the Button controller's `Button is already attached`; reported |
| a part inside a nested instance root (`ui-*` element or `[data-ui-root]`, other than the Button attachments this family makes) | excluded from this calendar's queries; a nested calendar owns its own parts |
| (at refresh and acknowledgement) a `cell` part with a missing or duplicate `data-ui-key` | `refresh()` throws `CollectionError` naming the key; that render is **not** acknowledged and nothing is projected or focused; the previous projection stays. Mutation-driven refreshes do not scan cells while a render is pending |
| (at refresh and acknowledgement) a `cell` part with no `date` part, several `date` parts, or a `date` part that is not a native `<button>` | the same `CollectionError`-style failure (`TypeError` for a wrong element) |
| a `cell` whose key matches no cell of the current descriptor | **foreign**: ignored; its host attributes are left alone, except that a controller-owned projection it carried from an earlier render is released |
| a descriptor cell with no rendered `cell` in the acknowledged render | **missing**: never focused, never given a tab stop; the single tab stop falls back (5.3, rule 6) |
| more descriptor grids than `grid` parts | the surplus grids are never rendered or projected; reported **once** per attachment with `reportError`; the calendar stays ready |
| removing or replacing any part while attached | follows the refresh lifecycle (6.4); optional parts rebind in place; only the loss of every `grid` part returns the element to waiting (uncontrolled value and focus are preserved, 6.4) |

Further rules:

1. **Document order is identity** for repeated parts: the *i*-th `grid` renders `view.grids[i]`; the *i*-th `heading` shows the heading of grid *i*.
2. **Heading parts.** With exactly one `heading` part and more than one grid it shows the visible-range `title`; otherwise heading *i* shows grid *i*'s `heading`; surplus headings are emptied. Text is written only when it changes.
3. **Keys.** Grid key = ISO of the grid's first date. Week key = `${grid.key}:w${ISO of the week's first date}`. Cell key = `${grid.key}:${ISO}`. A host may reuse DOM by key across revisions.
4. **Placeholders.** A `null` cell is an empty `<td>` the host renders and the controller ignores.
5. **Weeks and days.** A `{days: n}` duration with n < 7 renders one grid of n columns starting at the visible start; n ≥ 7 or `{weeks}` renders week-aligned rows. Such grids have no outside-month cells (`outsideMonth` false).
6. **Missing optional parts** disable only their own feature: no `previous`/`next` means paging is by keyboard only; no `status` means no announcements; no `error` means no error wiring; no pickers means no picker items in use (the descriptor still carries them).
7. **Tab stop before acknowledgement.** A host date button without `tabindex="-1"` is natively tabbable until the controller projects its tab stop at acknowledgement. This is host-authored markup, not a controller defect.

## 3. API

### 3.1 Options

Options are camelCase and `update(options)` replaces the complete snapshot (omitted fields revert to their defaults). A date-valued option accepts a value object (`CalendarDate`, `CalendarDateTime`, `ZonedDateTime`) **or its ISO string** (`2026-03-11`, `2026-03-11T09:30`, `2026-03-11T09:30:00+00:00[Europe/London]`); a string that does not parse throws `TypeError`.

```ts
import type { CalendarDate, CalendarDateTime, ZonedDateTime, DateDuration, CalendarIdentifier, Calendar as ICalendar } from '@internationalized/date';

export type DateValue = CalendarDate | CalendarDateTime | ZonedDateTime;
export type DateInput = DateValue | string;
export type CalendarSelectionMode = 'single' | 'multiple';
export type PageBehavior = 'single' | 'visible';
export type DayOfWeekName = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export interface HeadingFormat {            // CalendarHeadingFormatOptions
  day?: 'numeric' | '2-digit';
  month?: 'numeric' | '2-digit' | 'long' | 'short' | 'narrow';
  year?: 'numeric' | '2-digit';
  era?: 'long' | 'short' | 'narrow';
}
export interface YearPickerFormat { year?: 'numeric' | '2-digit'; era?: 'long' | 'short' | 'narrow' }

export type FocusReason = 'keyboard' | 'pointer' | 'touch' | 'pen' | 'virtual' | 'focus' | 'page' | 'picker';
export type SelectReason = 'keyboard' | 'pointer' | 'touch' | 'pen' | 'virtual';

export interface ValueRequest {              // detail of ui-value-request
  value: DateValue | readonly DateValue[] | null;   // the proposed complete value (single: one date or null; multiple: an array)
  iso: string | readonly string[];                  // '' / [] for empty
  date: DateValue;                                  // the date the user acted on (emitted in the value's calendar)
  reason: SelectReason;
  originalEvent?: Event;
}
export interface ValueChange {               // detail of ui-value-change (uncontrolled commits only)
  value: DateValue | readonly DateValue[] | null;
  iso: string | readonly string[];
  reason: SelectReason;
}
export interface FocusRequest {              // detail of ui-focus-request
  value: CalendarDate;                              // in the display calendar
  iso: string;
  reason: FocusReason;
  originalEvent?: Event;
}

export interface CalendarOptions {
  selectionMode?: CalendarSelectionMode;            // 'single'
  value?: DateInput | null | readonly DateInput[];  // controlled when !== undefined; single: date or null; multiple: array
  defaultValue?: DateInput | null | readonly DateInput[];   // uncontrolled initial value
  focusedValue?: DateInput;                         // controlled focused date when !== undefined
  defaultFocusedValue?: DateInput | null;           // uncontrolled initial focused date; null = not given
  minValue?: DateInput | null;
  maxValue?: DateInput | null;
  isDateUnavailable?: (date: CalendarDate) => boolean;     // display-calendar date; true = unavailable
  disabled?: boolean;                               // false
  readOnly?: boolean;                               // false
  invalid?: boolean;                                // false
  autoFocus?: boolean;                              // false: focus the focused date once, after the first acknowledged render
  visibleDuration?: DateDuration;                   // { months: 1 }; exactly one of years, months, weeks, days
  pageBehavior?: PageBehavior;                      // 'visible'
  selectionAlignment?: 'start' | 'center' | 'end';  // 'center'
  firstDayOfWeek?: DayOfWeekName;                   // the locale's
  weeksInMonth?: number;                            // the calendar system's count for the month; positive integer
  weekdayStyle?: 'narrow' | 'short' | 'long';       // 'narrow'
  createCalendar?: (identifier: CalendarIdentifier) => ICalendar;   // @internationalized/date createCalendar
  locale?: string;                                  // nearest lang, then the document's, then the browser's (localeOf)
  timeZone?: string;                                // the first value's zone if zoned, else the browser's
  headingFormat?: HeadingFormat;
  monthPickerFormat?: 'narrow' | 'short' | 'long' | 'numeric' | '2-digit';   // 'short'
  yearPickerFormat?: YearPickerFormat;
  visibleYears?: number;                            // 20; positive integer
  generateParts?: boolean;                          // false (proposal P-1)
  // Direct attachment only; the element replaces them with DOM events:
  onValueRequest?: (request: ValueRequest) => boolean | void;   // false refuses an uncontrolled commit
  onValueChange?: (change: ValueChange) => void;
  onFocusRequest?: (request: FocusRequest) => boolean | void;
  onViewChange?: (change: ViewChange) => void;
}

export interface CalendarHandle extends Controller<CalendarOptions> {
  refresh(argument?: { viewRevision?: number }): void;
  /** The current descriptor with the current structural revision; null after destroy. */
  view(): ViewChange | null;
  /** Accepted selection in each value's own calendar. null (single) or [] (multiple) when empty. */
  readonly value: DateValue | readonly DateValue[] | null;
  /** Accepted focused date in the display calendar. */
  readonly focusedValue: CalendarDate;
  /** Move DOM focus to the focused date's button once it is rendered (waits for acknowledgement). */
  focus(): void;
}
export function attachCalendar(root: HTMLElement, options?: CalendarOptions): CalendarHandle;
```

**Element surface.** `ui-calendar` exposes `options` (the complete snapshot, excluding the four callbacks), `refresh(argument?)`, `focus()` (overrides `HTMLElement.focus`, forwards to the handle), and the read-only properties `view` (`ViewChange | null`), `value` and `focusedValue` (the handle readouts; `null` while not ready). Assigning to a read-only property throws in strict code.

**Scalar attributes** (each maps to one option field; booleans use presence; an invalid enum or number is "not set"):

| Attribute | Option | Type |
| --- | --- | --- |
| `selection-mode` | `selectionMode` | `single` \| `multiple` |
| `default-value` | `defaultValue` | ISO string, **single mode only** (in multiple mode an attribute is a `TypeError`: use `.options`) |
| `default-focused-value` | `defaultFocusedValue` | ISO string |
| `min-value`, `max-value` | `minValue`, `maxValue` | ISO string |
| `page-behavior` | `pageBehavior` | `single` \| `visible` |
| `selection-alignment` | `selectionAlignment` | `start` \| `center` \| `end` |
| `first-day-of-week` | `firstDayOfWeek` | `sun` … `sat` |
| `weeks-in-month` | `weeksInMonth` | number |
| `weekday-style` | `weekdayStyle` | `narrow` \| `short` \| `long` |
| `visible-years` | `visibleYears` | number |
| `locale`, `time-zone` | `locale`, `timeZone` | string |
| `disabled`, `read-only`, `invalid`, `auto-focus`, `generate-parts` | `disabled`, `readOnly`, `invalid`, `autoFocus`, `generateParts` | boolean |

There is **no** `value` or `focused-value` attribute (either would make the element silently controlled; SD-9). `visibleDuration`, `isDateUnavailable`, `createCalendar`, `headingFormat`, `yearPickerFormat` and structured values are options only.

**Validation (all throw `TypeError` from `attachCalendar`/`update`, before anything is touched; the element reports it and stays unready or, on update, restores the last accepted snapshot and throws to the setter, D-038):** `selectionMode` not one of the two; `value`/`defaultValue` not matching the mode (single: a date, string or `null`; multiple: an array of dates or strings; `null` in multiple mode is invalid, CA-06); `focusedValue` `null` (CA-06); an unparsable ISO string; `minValue` later than `maxValue`; `isDateUnavailable` or `createCalendar` not a function; `visibleDuration` not an object with exactly one key from `years|months|weeks|days` holding a positive integer; `pageBehavior`, `selectionAlignment`, `firstDayOfWeek`, `weekdayStyle`, `monthPickerFormat` outside their sets; `weeksInMonth`, `visibleYears` not positive integers; `locale`/`timeZone` not a valid tag or IANA zone (checked with `Intl`); booleans not `boolean`; callbacks not functions. A value outside `minValue..maxValue` is **valid input** (it renders as an invalid selection). Control mode (controlled when the field is not `undefined`) is fixed per attachment for both `value` and `focusedValue`: an `update` that switches either is `rejected` and leaves state unchanged (D-038 propagation).

### 3.2 Handle semantics

- `update(options)` replaces the snapshot, never emits `ui-value-request`, `ui-value-change` or `ui-focus-request`, and may issue a new view revision (reason `options`).
- `refresh()` re-observes parts, the environment (locale from `lang`, time zone, direction, today) and, when no render is pending, rescans the rendered cells and reprojects. `refresh({viewRevision: n})` additionally acknowledges revision `n` (2.3 rules and 6.2). `refresh({})` equals `refresh()`. A non-integer or non-positive `viewRevision` throws `TypeError`.
- `focus()` asks for DOM focus on the focused date's button. If the render is not acknowledged or the cell is not rendered yet, the request waits for the acknowledgement; it is dropped if focus moves outside the calendar first or a later focus request replaces it. It never focuses a missing node.
- `destroy()` is idempotent, restores controller-owned attributes that still equal the last write, removes owned generated IDs, cancels the first-view task and the announcement timer, destroys the two Button attachments and stops both owners. An old handle can never mutate a later attachment on the same root.
- Readouts (`value`, `focusedValue`, `view()`) return the accepted state; they never trigger requests.

### 3.3 Events

All four events already exist in `UI_EVENTS`; no name is added. All bubble and are composed, are dispatched on the calendar host, and are **never** dispatched for `update()`.

1. **`ui-value-request`** (cancelable). One per eligible user selection action, even if the host then refuses it. Detail `ValueRequest`. An action is *eligible* when the calendar is not disabled or read-only and the date is neither disabled nor unavailable. `preventDefault()` refuses an uncontrolled commit; in controlled mode it changes nothing (the host answers with `update`). Reasons: `pointer`, `touch`, `pen` (from the click's `PointerEvent.pointerType`), `keyboard` (Enter or Space activation), `virtual` (a click with `detail === 0` that was not preceded by a key press, e.g. assistive technology or `element.click()`).
2. **`ui-value-change`** (non-cancelable). After an **uncontrolled** commit that changed the value. Not after refusals, not for a request that re-selects the same single date, never in controlled mode (the host already holds the value).
3. **`ui-focus-request`** (cancelable). One per user action that would change the focused date: arrow, Home, End, Page keys, previous/next buttons, picker changes, a pointer press on a date, a DOM focus move onto a different date button. Detail `FocusRequest`. `preventDefault()` refuses an uncontrolled change. A move that results in the same date (for instance an arrow key at the `minValue`) raises **no** request. Constraining a focused date because options changed raises none (it is not a user action).
4. **`ui-view-change`** (non-cancelable). Detail `ViewChange` (2.3). Issued on structural change only.

**Ordering for one user action:** native event → the request (`ui-value-request` before `ui-focus-request` for a date press, as the source selects before it focuses) → synchronous host `update` (if any, queued and applied after the request returns) → for an uncontrolled accepted request the commit, then `ui-value-change` → a structural change, if any, then `ui-view-change`. Reentrant host calls made from a listener are queued on the owning machine and processed after the current step.

### 3.4 Part attributes (host-authored, read by the controller)

| Attribute | On | Values | Meaning |
| --- | --- | --- | --- |
| `data-ui-key` | `cell` | non-empty string equal to a descriptor cell key | identity of the rendered cell |
| `tabindex="-1"` | `date` | host-authored initial value | see 2.4 rule 7 |
| `aria-label`, `aria-labelledby` | root | host name of the calendar | the grid label is composed from it (5.4); read at attach and at each refresh |
| `aria-describedby`, `aria-details` | root | host | untouched (host-owned) |
| `lang`, `dir` | root or any ancestor | host | locale and direction sources (`localeOf`, `directionOf`); root and descendants observed, ancestors at `refresh()` |

## 4. API mapping

Source rows come from the slice. "Class" uses the contract-compilation vocabulary. Members that exist only to be spread onto a DOM element are grouped into enumerated native attribute groups; every behavioural member has its own row. "Req" lists the requirement IDs whose cases exercise the row.

### 4.1 `Calendar`, `CalendarProps`, `AriaCalendarProps`, `CalendarProps` (stately), `CalendarPropsBase`, `CalendarRenderProps`, `CalendarContext`

| Source member | Source behaviour / default | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `selectionMode` | `'single'` \| `'multiple'`, default single; the value type follows the mode | behaviour | `selectionMode` option and `selection-mode` attribute. Fixed for an attachment, like the control mode: an `update` that changes it is rejected and leaves state unchanged (the source lets the prop change; SD-8) | 001, 102 | implement |
| `value` | controlled value; scalar (single, `null` allowed) or readonly array (multiple) | behaviour | `value` option (ISO string or value object); controlled iff `!== undefined`; no attribute | 001, 014 | implement (CA-06) |
| `defaultValue` | uncontrolled initial value | behaviour | `defaultValue` option; `default-value` attribute (single only) | 001, 012 | implement |
| `onChange` | called with `CalendarValueType<MappedDateValue<T>, M>` after every set | behaviour | **request and acceptance**: `ui-value-request` (cancelable) then, uncontrolled only, `ui-value-change`; `onValueRequest`/`onValueChange` for direct attachment. Emitted values keep the original calendar and time (`normalizeValue`) | 001, 003, 014 | implement (SD-1) |
| `focusedValue` | controlled focused date (null means uncontrolled) | behaviour | `focusedValue` option, controlled iff `!== undefined`; constrained to min/max when read; `null` rejected | 003, 014 | implement (CA-06, SD-2) |
| `defaultFocusedValue` | uncontrolled initial focus (constrained) | behaviour | `defaultFocusedValue` option and `default-focused-value` attribute; fallback order: this, first selected date, today (all constrained) | 003, 005 | implement |
| `onFocusChange` | called with the new `CalendarDate` | behaviour | `ui-focus-request` (cancelable, every user move) / `onFocusRequest`; there is no accepted-change notice for focus (the host observes `ui-view-change` or reads `focusedValue`) | 002, 003, 014 | implement (SD-1) |
| `minValue`, `maxValue` | earliest/latest selectable date; dates outside are invalid (disabled), focus is constrained | behaviour | options and attributes; ISO string or value object; `null` clears | 004 | implement |
| `isDateUnavailable` | per-date callback; true = unavailable (focusable, not selectable) | behaviour | function option; called with display-calendar `CalendarDate`s; a throw is reported once per snapshot with `reportError` and the date is treated as unavailable | 004, 112 | implement |
| `isDisabled` | disables the calendar | behaviour | `disabled` option and attribute; root token `disabled`, grid `aria-disabled`, every date, picker and the Button parts disabled | 004, 102 | implement |
| `isReadOnly` | immutable value; navigation and focus still work | behaviour | `readOnly` option, `read-only` attribute; root token `readonly`, grid `aria-readonly`; no `ui-value-request` | 004 | implement |
| `isInvalid` | the current selection is invalid | behaviour | `invalid` option and attribute; effective invalid = option **or** any selected date unavailable or outside min/max; root token `invalid`, selected invalid cells `aria-invalid` and `aria-describedby` the error part | 004, 108 | implement |
| `validationState` (deprecated), `errorMessage` | deprecated alias; `errorMessage` omitted by RAC | compatibility | not adopted (`invalid` and the `error` part replace them) | 004 | compatibility difference (SD-3) |
| `autoFocus` | focus the calendar when it mounts | behaviour | `autoFocus` option and `auto-focus` attribute; focuses the focused date once per attachment, after the first acknowledged render; later updates do not move focus | 110 | implement |
| `visibleDuration` | default `{months: 1}`; affects paging | behaviour | `visibleDuration` option (CA-12) | 005 | implement |
| `pageBehavior` | `'visible'` (default) pages by the whole duration, `'single'` by one unit | behaviour | option and attribute | 005 | implement |
| `selectionAlignment` | initial window alignment: `start`, `center` (default), `end` | behaviour | option and attribute; applied at attach, on a duration or calendar change | 005 | implement |
| `firstDayOfWeek` | `sun`…`sat` | behaviour | option and attribute; passed to every week computation (including the ones the source forgets, P-5) | 006 | implement |
| `weeksInMonth` | overrides the locale's week count | behaviour | option and attribute; month-based durations only | 006 | implement |
| `createCalendar` | `(identifier) => Calendar` | behaviour | function option, default the library's `createCalendar` | 009 | implement |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | root name and relations; grid label composed with the range | native-platform | host attributes on the root; the grid label is composed from them (5.4); description and details untouched | 012 | native equivalent |
| `id` | element id | native-platform | native `id` on the root | 012 | native equivalent |
| `children` (node or render function over `CalendarRenderProps`) | host composition | host-rendering | the host's markup (2.2) and the descriptor render (2.3) | 010, 012 | native equivalent |
| `slot` | slot name for context | framework-integration | none | n/a | framework-only |
| `className`, `style`, `render` | styling and element replacement | appearance / framework-integration | host markup; no class, no style written | n/a | appearance deferred / framework-only |
| `GlobalDOMAttributes<HTMLDivElement>` (70 members: `dir`, `lang`, `hidden`, `inert`, `translate`, `suppressHydrationWarning` and the 64 React event-handler props from `onClick` to `onTransitionStartCapture`) | pass-through to the root `<div>` | native-platform / framework-integration | native attributes and `addEventListener` on `ui-calendar`; `dir` and `lang` are also the direction and locale sources; the React-only members have no counterpart | 012 | native attribute group (framework-only for the handler props and `suppressHydrationWarning`) |
| `CalendarContext` | provider of props to descendants | framework-integration | none: parts find the root by DOM containment | 016 | framework-only |
| `CalendarRenderProps.isDisabled`, `.isInvalid` | root `data-disabled`, `data-invalid` | behaviour | root `data-ui-state` tokens `disabled`, `invalid` | 004 | implement |
| `CalendarRenderProps.state` | the `CalendarState` object | behaviour | the descriptor, `view()`, `value`, `focusedValue`; members map in 4.2 | 010 | implement (as readouts) |

### 4.2 `CalendarState` and `CalendarSelectionMode`

| Source member | Source behaviour | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `selectionMode` | the mode | behaviour | `options.selectionMode` | 001 | implement |
| `value` | accepted selection in the **display** calendar | behaviour | `handle.value` returns values in each value's own calendar; the display-calendar conversion is internal | 001, 009 | implement (SD-4) |
| `setValue` | set value, `null` clears | behaviour | internal; a user action reaches it through a cell press; `null` clearing in the source is reachable only through the host | 001 | compatibility difference (no public setter; controlled hosts use `update`) |
| `isDisabled`, `isReadOnly` | flags | behaviour | tokens and `aria-*` (4.1) | 004 | implement |
| `visibleDuration`, `visibleRange` | duration and `{start, end}` | behaviour | `view.visibleStart`, `view.visibleEnd`; option | 005, 010 | implement |
| `minValue`, `maxValue` | bounds | behaviour | options; first and last available date get the strings `minimumDate`, `maximumDate` in their labels | 004 | implement |
| `timeZone` | zone of the displayed dates | behaviour | `view.timeZone`; option `timeZone` | 109 | implement |
| `validationState` (deprecated), `isValueInvalid` | invalid selection | behaviour | the effective invalid flag (4.1) | 004 | implement |
| `focusedDate`, `setFocusedDate` | accepted focus; set focus | behaviour | `handle.focusedValue`; user moves become `ui-focus-request` | 003 | implement |
| `focusNextDay`, `focusPreviousDay` | ±1 day | behaviour | ArrowRight / ArrowLeft (reversed in RTL) | 002 | implement |
| `focusNextRow`, `focusPreviousRow` | ±1 week; a `days` duration pages instead | behaviour | ArrowDown / ArrowUp | 002 | implement |
| `focusNextPage`, `focusPreviousPage` | focus and window move by `pageDuration`, window re-aligned and constrained | behaviour | next / previous buttons (reason `page`); window start carried as intent (CA-14) | 005, 105 | implement |
| `focusSectionStart`, `focusSectionEnd` | start/end of the focused month (week for week durations; visible range for day durations) | behaviour | Home / End | 002 | implement |
| `focusNextSection(larger)`, `focusPreviousSection(larger)` | ±1 unit of the duration; `larger` is ±1 year (months), ±1 month (weeks), a page (days) | behaviour | PageDown / PageUp and Shift+PageDown / Shift+PageUp | 002 | implement |
| `selectFocusedDate`, `selectDate` | select (toggle in multiple mode); skip unavailable; no-op when disabled or read-only; normalised through `previousAvailableDate` | behaviour | Enter, Space and pointer through the native click on the date button; one `ui-value-request` | 001, 004 | implement |
| `isFocused`, `setFocused` | focus is within the grid | behaviour | observed from `focusin`/`focusout` (machine context `focusWithin`); never a command | 002, 015 | implement (observation) |
| `isInvalid(date)` | outside min/max | behaviour | cell `disabled` | 004 | implement |
| `isSelected(date)` | selected, false for disabled or unavailable dates | behaviour | cell `selected` token and `aria-selected` | 001, 004 | implement |
| `isCellFocused(date)` | `isFocused` and same day | behaviour | the native `:focus` of the date button; the focused date is the tab stop | 002 | native equivalent |
| `isCellDisabled(date)` | disabled, outside the visible range, or outside min/max | behaviour | cell `disabled` token, native `disabled` on the date button | 004 | implement |
| `isCellUnavailable(date)` | `isDateUnavailable` | behaviour | `data-ui-unavailable="true"`, `aria-disabled="true"` | 004 | implement |
| `isPreviousVisibleRangeInvalid()`, `isNextVisibleRangeInvalid()` | the day before the start / after the end is outside min/max | behaviour | `view.previous.available`, `view.next.available`; native `disabled` on the buttons | 004, 005 | implement |
| `getDatesInWeek(weekIndex, startDate?)`, `getWeeksInMonth(startDate?)` | the week rows; `null` placeholders at the calendar-system edge | behaviour | `grids[].weeks[].cells` (with `null`) | 006, 009 | implement |
| `CalendarSelectionMode` | `'single' \| 'multiple'` | behaviour | type `CalendarSelectionMode` | 001 | implement |

### 4.3 `CalendarGrid`, `CalendarGridHeader`, `CalendarGridBody`, `CalendarHeaderCell`

| Source member | Source behaviour | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `CalendarGrid` | `<table role="grid">`, label = calendar label + range, `aria-readonly`, `aria-disabled`, `aria-multiselectable` (multiple); keyboard handlers; focus within tracking | behaviour | the `grid` part; the controller writes `role="grid"` and these attributes (5.4); keys handled by one delegated listener on the root | 002, 006, 012 | implement |
| `CalendarGridProps.children` | render function over dates, or `CalendarGridHeader` + `CalendarGridBody` | host-rendering | the host render (2.3) or the renderer | 010 | implement |
| `CalendarGridProps.offset` | `DateDuration` offset from the visible start | behaviour | the grid's document-order index (month offsets); not a free `DateDuration` | 005 | compatibility difference (SD-5) |
| `CalendarGridProps.weekdayStyle` | per-grid header style, default `narrow` | behaviour | calendar-level option and attribute (SD-5) | 006 | compatibility difference |
| `CalendarGridProps.className`, `.style`, `.render` and `GlobalDOMAttributes<HTMLTableElement>` (70) | styling, React | appearance / native-platform | host attributes on the `<table>` | n/a | appearance deferred / native attribute group |
| `CalendarGridHeader` | `<thead aria-hidden="true">` with one row of header cells | behaviour | the `grid-header` part; the controller writes `aria-hidden="true"` | 006 | implement |
| `CalendarGridHeaderProps.children` | `(day) => <CalendarHeaderCell>` | host-rendering | `weekdays` in the descriptor | 006, 010 | implement |
| `CalendarGridHeaderProps` styling and `GlobalDOMAttributes<HTMLTableSectionElement>` (70) | | appearance / native-platform | host attributes | n/a | native attribute group |
| `CalendarHeaderCell`, `CalendarHeaderCellProps.children`, `.id` | `<th>` with the weekday text | host-rendering / native-platform | host `<th data-ui-part="header-cell">` rendered from `weekdays`; `id` and `abbr` are host attributes | 006 | native equivalent |
| `CalendarHeaderCellProps` styling and `GlobalDOMAttributes<HTMLTableHeaderCellElement>` (70) | | appearance / native-platform | host attributes | n/a | native attribute group |
| `CalendarGridBody` | `<tbody>` with `weeksInMonth` rows | behaviour | the `grid-body` part; weeks in the descriptor | 006 | implement |
| `CalendarGridBodyProps.children` | `(date) => <CalendarCell>` | host-rendering | `weeks[].cells[]` | 010 | implement |
| `CalendarGridBodyProps` styling and `GlobalDOMAttributes<HTMLTableSectionElement>` (70) | | appearance / native-platform | host attributes | n/a | native attribute group |

### 4.4 `CalendarCell`, `CalendarCellProps`, `CalendarCellRenderProps`

| Source member | Source behaviour | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `CalendarCell` | `<td role="gridcell">` around an interactive `<div role="button">` | behaviour | `cell` part (`<td>`, implicit gridcell inside `role="grid"`) around a native `date` `<button>` | 001, 002 | implement (native button instead of `div role=button`, SD-6) |
| `CalendarCellProps.date` | the date to render | behaviour | `cell.date` in the descriptor; the host renders the cell for that key | 010 | implement |
| `CalendarCellProps.children` | default content = formatted day | host-rendering | `cell.text`; the host may render more inside the button | 010 | native equivalent |
| `CalendarCellProps.onHoverStart`, `onHoverEnd`, `onHoverChange` | hover callbacks | native-platform | `:hover` and native pointer events | n/a | native equivalent |
| `CalendarCellProps` styling and `GlobalDOMAttributes<HTMLTableCellElement>` (70) | | appearance / native-platform | host attributes on the `<td>` | n/a | native attribute group |
| `CalendarCellRenderProps.date`, `.formattedDate` | the date and its locale day text | behaviour | `date`, `day`, `text` | 006, 009 | implement |
| `.isHovered` (`data-hovered`) | mouse hover | native-platform | `:hover` | n/a | native equivalent |
| `.isPressed` (`data-pressed`) | press in progress | native-platform | `:active`; the token `pressed` is **not** projected (CA-10) | 106 | compatibility difference (SD-7) |
| `.isSelected` (`data-selected`) | selected and selectable | behaviour | `td` token `selected`, `aria-selected="true"` | 001 | implement |
| `.isSelectionStart`, `.isSelectionEnd` | range endpoints | behaviour | none in this family (range-calendar owns `data-ui-range`) | n/a | deferred to range-calendar |
| `.isFocused` (`data-focused`) | focus within and focused date | native-platform | `:focus` on the date button; the tab stop is `tabindex="0"` | 002 | native equivalent |
| `.isFocusVisible` (`data-focus-visible`) | keyboard focus | native-platform | `:focus-visible` | n/a | native equivalent |
| `.isDisabled` (`data-disabled`) | disabled by min/max/disabled/outside range or month | behaviour | `td` token `disabled`, `aria-disabled`, native `disabled` on the button | 004 | implement |
| `.isOutsideVisibleRange` (`data-outside-visible-range`) | outside the visible range | behaviour | `data-ui-outside="true"` on the `td` (CA-05); `outsideVisibleRange` in the descriptor | 005, 006 | implement |
| `.isOutsideMonth` (`data-outside-month`) | outside the grid's month | behaviour | `data-ui-outside="true"` on the `td`; `outsideMonth` in the descriptor | 006 | implement |
| `.isUnavailable` (`data-unavailable`) | unavailable per callback | behaviour | `data-ui-unavailable="true"` on the `td`, `aria-disabled` on both | 004 | implement |
| `.isInvalid` (`data-invalid`) | part of an invalid selection | behaviour | `td` token `invalid`, `aria-invalid="true"` on the `td` and the button, `aria-describedby` the error part | 004, 108 | implement |
| `.isToday` (`data-today`) | the date is today in the time zone | behaviour | `td` token `current` and `aria-current="date"` on the button; the label gains the source's "Today, …" prefix | 007 | implement |

### 4.5 `CalendarHeading`, `CalendarHeadingProps`, `Heading`, `HeadingProps`

| Source member | Source behaviour | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `CalendarHeading` | `Heading` whose child is the formatted month of the visible start plus `offset`; from `HeadingContext` it is `aria-hidden` | behaviour | the `heading` part: the controller writes the text (only when it changes) and `aria-hidden="true"` | 008 | implement |
| `CalendarHeadingProps.offset` | months from the visible start | behaviour | the heading's document-order index among the grids (rule 2 of 2.4) | 005, 008 | compatibility difference (SD-5) |
| `CalendarHeadingProps.format` (`CalendarHeadingFormatOptions`: `day`, `month`, `year`, `era`) | `Intl` options; day shown when the duration is in days or weeks | behaviour | `headingFormat` option | 008 | implement |
| `HeadingProps.level` (default 3; the context uses 2) | heading level | native-platform | the host's element (`<h2>`, `<h3>`) | 008 | native equivalent |
| `HeadingProps` and `CalendarHeadingProps` inherited `HTMLAttributes<HTMLElement>` (278 members: `className`, `style`, `id`, `title`, `role`, `tabIndex`, `aria-*`, the React handler props and the other global attributes) | pass-through | native-platform / framework-integration | native attributes on the host's heading element, except `aria-hidden`, which the controller owns | 008 | native attribute group |

### 4.6 `CalendarMonthPicker`, `CalendarYearPicker` and their `Aria` and `Item` types

| Source member | Source behaviour | Class | Keel surface | Req | Disposition |
| --- | --- | --- | --- | --- | --- |
| `CalendarMonthPickerProps.children` (render function over `CalendarMonthPickerAria`) | host renders the control | host-rendering | the native `<select data-ui-part="month-picker">`; the host (or renderer) renders its `<option>`s from `view.monthPicker.items` | 008 | native equivalent |
| `CalendarMonthPickerProps.format` | `numeric` … `narrow`, default `short` | behaviour | `monthPickerFormat` option | 008 | implement |
| `CalendarMonthPickerAria['aria-label']` | localised "month" via `Intl.DisplayNames` | behaviour | `view.monthPicker.label`; written as `aria-label` only when the select has no name source (CA-09). If `Intl.DisplayNames` does not support `dateTimeField` the labels fall back to the strings `month` and `year` | 008 | implement |
| `CalendarMonthPickerAria.value` | the focused date's month number | behaviour | `view.monthPicker.value`; the controller writes the select's `value` when the option exists | 008 | implement |
| `CalendarMonthPickerAria.onChange` | sets the focused date to that month of the focused year | behaviour | the select's native `change` becomes `ui-focus-request` (reason `picker`) | 008 | implement |
| `CalendarMonthPickerAria.items` / `CalendarMonthPickerItem` (`id`, `date`, `formatted`) | the months of the focused year in the calendar system (a Hebrew leap year has 13) | behaviour | `monthPicker.items` (`id` the month number as a string, `date` ISO, `text`) | 008, 009 | implement |
| `CalendarYearPickerProps.children`, `.format` | host renders; `year` and `era` formatting | host-rendering / behaviour | the native `<select data-ui-part="year-picker">`; `yearPickerFormat` option | 008 | implement |
| `CalendarYearPickerProps.visibleYears` | default 20; a window around the focused year, constrained by min and max | behaviour | `visibleYears` option and attribute | 008 | implement |
| `CalendarYearPickerAria.value`, `.onChange`, `.items` / `CalendarYearPickerItem` | the item id is the list **index** (eras can change inside the window) | behaviour | `yearPicker.items[].id` is the index as a string; `value` is the id of the focused year; `change` becomes `ui-focus-request` (reason `picker`) | 008 | implement |
| `CalendarMonthPicker`, `CalendarYearPicker` neither own a value | they move focus and the window | behaviour | no second selected-date owner; picker changes raise `ui-focus-request` only | 008 | implement |

### 4.7 Slice records with no Keel member of their own

| Record(s) | Disposition |
| --- | --- |
| `DateValue`, `MappedDateValue`, `RangeValue` (react-aria and react-stately copies) | types: `DateValue` from `@internationalized/date`; mapped value types are the emitted `DateValue` classes (4.1 `onChange`) |
| `DateFormatter`, `Key`, `KeyboardEvent`, `FocusableElement`, `FocusableOptions`, `FocusableProps`, `HoverEvent`, `HoverEvents` | platform and framework types: `DateFormatter` is consumed internally from the date library; the rest have native counterparts (`KeyboardEvent`, `:focus`, `:hover`) |
| `RenderProps`, `StyleRenderProps`, `DOMRenderProps`, `DOMRenderFunction`, `SlotProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `ContextValue` | React rendering plumbing: framework-only |
| `CalendarStateContext`, `RangeCalendarStateContext`, `RangeCalendarContext` | React contexts: framework-only |
| `RangeCalendar`, `RangeCalendarProps`, `RangeCalendarRenderProps`, `RangeCalendarState`, `AriaRangeCalendarProps` | owned by the `range-calendar` family; this contract makes the shared surface explicit (section 12) |
| `DateField`, `DateFieldProps`, `DateFieldRenderProps`, `DateFieldState`, `AriaDateFieldProps`, `DateSegment`, `DateSegmentProps`, `DateSegmentRenderProps`, `DateSegmentType`, `SegmentType`, `Granularity`, `Node`, `TimeField`, `TimeFieldProps`, `AriaTimeFieldProps`, `TimePickerProps`, `TimeValue`, `MappedTimeValue`, `ValidationResult`, `ValidationState` | owned by the date and time field families |
| `CalendarSelectionMode`, `PageBehavior` | types adopted (3.1) |
| `Heading`, `HeadingProps` | covered in 4.5; the native heading element belongs to the host |

### 4.8 Keel additions with no source member

| Surface | Purpose | Req |
| --- | --- | --- |
| `locale`, `timeZone` options and attributes | the DOM has no React provider for locale and the source reads `today` from the zone | 009, 109 |
| `generateParts` option (P-1) | HTML-only consumers | 107 |
| `view()`, `ui-view-change`, `refresh({viewRevision})` | the shared host-rendering protocol (shared-rules section 3) | 010 |
| `status`, `error` parts | host-supplied live region (D-005) and the host's error text with `aria-describedby` wiring | 103, 108 |
| `data-ui-part` vocabulary | `previous`, `next`, `heading`, `grid`, `grid-header`, `grid-body`, `header-cell`, `cell`, `date`, `month-picker`, `year-picker`, `status`, `error` | 012 |

### 4.9 Value channels and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| selected date(s) | `value` (not `undefined`) | `defaultValue`, else empty | `ui-value-request`, then `ui-value-change` (uncontrolled commits only) | the host assigns the next `.options` snapshot; the accepted state is the new `value`; no event | none: the calendar is not a form control and ignores form `reset` | **none**: not applicable (CA-07); no `name`, no hidden input, no `ElementInternals` value |
| focused date | `focusedValue` (not `undefined`) | `defaultFocusedValue`, else the first selected date, else today (each constrained) | `ui-focus-request` | the host assigns the next snapshot | none | none |
| visible window | **not a channel**: derived from the accepted focused date and the page intent (CA-14) | `selectionAlignment` at attach | none (a `ui-view-change` reports it) | follows the accepted focus | none | none |
| open/active descendant | not applicable | | | | | |

The selection and focus channels are independent in every combination of controlled and uncontrolled. Focus never commits a selection, and a selection (single) raises a focus request only when the pressed date differs from the focused date. Edit buffers: none (no text editing in this family).

## 5. DOM ownership and semantics

### 5.1 Ownership table

"Restore" means conditional restore through `life.attr` / `life.style`: the original value (or absence) comes back on destroy only if the current value still equals the controller's last write; a later host write survives.

| Element / part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| root (`ui-calendar` or the direct root) | tag, `id`, `class`, `lang`, `dir`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, children | `data-ui-root="calendar"`; `data-ui-state` tokens (`disabled`, `readonly`, `invalid`, `empty`); `role="application"` **only if the host wrote no `role`** (source parity); element: `data-ui-ready` | none | restore on destroy |
| `grid` (`<table>`) | `id`, `class`, `lang`, `dir`, extra attributes, `<caption>` if the host wants one | `role="grid"`; `aria-label` (5.4); `aria-labelledby` (only when the root has one, with a generated or host `id` on the grid); `aria-readonly` (read-only); `aria-disabled` (disabled); `aria-multiselectable` (multiple) | the table | restore; a controller-generated `id` is removed on destroy |
| `grid-header` (`<thead>`) | content (rendered weekday cells) | `aria-hidden="true"` | | restore |
| `grid-body` (`<tbody>`), `<tr>`, `header-cell` (`<th>`) | all content and attributes | none | | none |
| `cell` (`<td>`) | `data-ui-part`, `data-ui-key`, `class`, other attributes, content | `data-ui-state` tokens (`selected`, `current`, `disabled`, `invalid`); `data-ui-outside`, `data-ui-unavailable`; `aria-selected="true"` (selected and selectable); `aria-disabled="true"` (disabled or unavailable); `aria-invalid="true"` (invalid selection) | the cell | restore at release (a cell that leaves the descriptor, or destroy) |
| `date` (`<button>`) | `type="button"`, initial `tabindex="-1"`, text content, `class` | `tabindex` (`0` for the one tab stop, else `-1`); native `disabled` (disabled cells); `aria-disabled="true"` (unavailable); `aria-label`; `aria-current="date"` (today); `aria-invalid="true"`; `aria-describedby` (the error part's id, invalid cells only) | the button: focus, click | restore |
| `previous`, `next` (`<button>`) | text, `class`, `aria-label` if the host names it | native `disabled` (range unavailable or calendar disabled); a default `aria-label` (CA-09); whatever the Button controller writes (`type="button"` if absent, `data-ui-root="button"`, `data-ui-state` tokens `disabled`/`pressed`) | the button | restore; the Button attachment is destroyed with the calendar |
| `heading` | element choice and level, attributes | text content; `aria-hidden="true"` | | text restored only if it still equals the last write; attribute restored |
| `month-picker`, `year-picker` (`<select>`) | `id`, `class`, `<option>` children (host or renderer) | `value` (when the option exists); native `disabled`; a default `aria-label` (CA-09) | the select, its `change` event | restore; the value is not restored (the host content is replaced anyway) |
| `status` | the element, persistent and initially empty | `role` (`status`), `aria-live` (`polite`), `aria-atomic` (`true`); text content | | attributes restored; text cleared on destroy if it still equals the last message |
| `error` | the text, element, `id` if any | `hidden` (present unless the effective invalid flag is true and the part has non-empty text); `id` (generated `ui-calendar-<n>` only if absent) | | restore; the generated id is removed |
| generated children (P-1 only) | none | all children of `grid-header`, `grid-body` and the pickers | | 5.7 |

The controller writes **no** inline style, class, colour, font, border or transform (section 8).

### 5.2 Value ownership and requests

1. **Selection** has the two modes of shared rules 7. Controlled (`value !== undefined`): a user action emits `ui-value-request` and nothing else changes; the host answers with `update`. Uncontrolled: an action that no listener cancels commits at the end of the same step, then `ui-value-change` follows. No timeout transfers ownership; a host that never answers leaves the value unchanged.
2. **Proposal construction.** Single mode proposes `[date]`; pressing the already-selected date proposes the same value (a request is still raised, no change follows). Multiple mode toggles the date: absent → appended; present (`isSameDay`, whatever its calendar, time or zone) → removed, order of the remaining dates preserved (insertion order, as the source). Each proposed date is normalised exactly as the source `normalizeValue`: constrained to min/max, moved back to the nearest earlier available date (`previousAvailableDate`; if none the action is dropped with no request), converted to the calendar of the existing value (Gregorian if none), and given the existing value's time or zone fields when the existing value is a date-time. A press on an unavailable date never reaches this step.
3. **Epochs.** Every `update` increments the owner's `epoch`. A commit scheduled by an earlier request carries its epoch; a mismatch is ignored as stale (a host `update` made inside the listener wins).
4. **Focus** follows the same two modes with the same epoch rule; its commit also sets the window start (CA-14).
5. After every request resolves without a state change (cancelled, or controlled and not yet accepted) the owner receives `RESYNC`, which re-projects owned DOM that user input may have drifted: a picker's `value` returns to the accepted item, and DOM focus returns to the accepted focused date's button if focus is inside the grids on another date.
6. **Window.** The visible window is not a channel. It follows the accepted focused date by the source rules: a focused date before the window aligns the window end-wise, one after it aligns start-wise, `selectionAlignment` positions the initial window and re-positions after a `visibleDuration`, calendar or locale change, and `constrainStart` keeps it inside min and max.
7. **Constraint.** The effective focused date is always `constrainValue(date, min, max)`. A host `focusedValue` outside the bounds is shown constrained; no request is raised for the constraint (SD-2).
8. **Environment.** Locale, display calendar, time zone, direction and today are observed (5.9) and enter the machine as event data; transitions read none of them from the DOM.

### 5.3 Focus model (reused by `range-calendar` and the date pickers)

1. **Roving tab stop.** Exactly one `date` button has `tabindex="0"`: the in-month occurrence of the accepted focused date in the first grid that contains it, provided it is rendered in the acknowledged render and enabled. Every other rendered date button has `tabindex="-1"`. Disabled buttons also carry the native `disabled`. Repeated adjacent-month dates are outside-month cells, hence disabled, so a date has at most one focusable occurrence.
2. **Where DOM focus goes.** The controller moves DOM focus only (a) to follow an accepted focus change while focus is within the grids (`focusWithin`) or a focus intent is pending, (b) for `autoFocus` once, (c) for `handle.focus()`, (d) when the previous or next button it just disabled had focus (source: `setFocused(true)` on the body), (e) to recover a lost focus (rule 5). It never steals focus from outside the calendar.
3. **Gating.** A focus intent is a flag in the view owner. It is applied only to a cell that exists in the **acknowledged** current render; otherwise it waits for the acknowledgement; it is dropped when focus leaves the calendar, when another intent replaces it, or at destroy. A cell present in the DOM from a stale render is never focused: after a structural change the cell must come from the scan done at the current revision's acknowledgement.
4. **Focus events.** `focusin` on a date button sets `focusWithin`; when its date differs from the accepted focus date (programmatic `focus()`, assistive technology, a pointer focus the engine performed) it raises one `ui-focus-request` with reason `focus`. `focusout` with a `relatedTarget` outside the calendar clears `focusWithin`.
5. **Recovery.** At every acknowledgement and every refresh the view owner observes: `focusWithin` is true but `document.activeElement` is `body`, `null` or not inside the root (the focused node was removed or disabled). That means focus was lost to a render, so the intent `recover` is set. Target: the accepted focused date's button; if it is not rendered or is disabled, the **nearest rendered enabled date button** (smallest absolute day distance, ties earlier); if none exists, nothing is focused and `focusWithin` is cleared. Focusing the nearest cell raises the ordinary `focus` request (rule 4), which is how the focused date follows.
6. **Fallback tab stop.** If the focused date has no rendered enabled button, the first rendered enabled date button in document order is the tab stop, so the calendar stays reachable.
7. **Previous and next.** They are disabled (native `disabled`, then `button.refresh()`) when `view.previous.available` / `view.next.available` is false or the calendar is disabled. Before writing `disabled` the controller observes whether the button holds focus; if so it sets the focus intent for the grids.
8. **Pointer focus.** `mousedown` on a date button has its default prevented, so no engine moves focus at press time (the source's `preventFocusOnPress`); the click performs select then focus. Disabled buttons receive no events.
9. **Read-only and unavailable dates** are focusable and pressable for focus only: the click raises the focus request (reason by pointer type) and no value request.

### 5.4 Naming, labels and descriptions

- **Grid label.** `aria-label` = the root's `aria-label` (trimmed) plus the grid's `rangeDescription`, joined by `", "` (source). A root `aria-labelledby` is copied to the grid as `"<grid id> <root ids>"` with a controller-generated grid `id` if absent, and the grid `aria-label` then carries only the range description (source `useLabels`). The root's own label is never rewritten (SD-10).
- **Range description** (aria wording): for one month `"March 2026"`; for several `"March 2026 to April 2026"` (the `dateRange` string); for day or week durations `"March 8 2026 to March 14 2026"` style via the locale's `formatRangeToParts` (ported from the source `formatRange`). The era is shown for BC dates in the Gregorian calendar.
- **Cell label** (`aria-label` on the date button): long weekday, day, long month, year in the display calendar and zone, then: today → `todayDate` ("Today, …"); selected → `dateSelected` ("… selected"); both → `todayDateSelected`; then `", First available date"` when the date is `minValue`, else `", Last available date"` when it is `maxValue`.
- **Selected-date description** (announced, 5.8): single or one date → `selectedDateDescription` with the formatted date; several → the dates joined by `Intl.ListFormat`; none → empty (nothing announced).
- **Strings.** Source strings for the 34 locales are ported to `src/behaviours/calendar/strings.ts` (Apache-2.0, attributed, CA-04); lookup follows the source's language fallback (exact locale, then language, then `en-US`).
- **Defaults for names** (CA-09): the controller writes `aria-label` (`previous`/`next` strings, picker `Intl.DisplayNames` text) only while the part has no name source; the check repeats at every refresh and a host name removes the controller's.
- **Heading** is `aria-hidden="true"`: the grid label already carries the range for assistive technology (source). Its text is visual.
- **Error.** `invalid` plus a non-empty `error` part: `hidden` is removed and an `id` ensured; selected invalid cells get `aria-invalid="true"` and `aria-describedby` = that id. Effective valid: `hidden` is added and the cells' attribute removed.

### 5.5 Keyboard

One delegated `keydown` listener on the root acts only when `event.target` is a date button owned by this calendar. It ignores events that are already `defaultPrevented`, composing, or carry Ctrl, Meta or Alt (so browser shortcuts survive), and Shift on every key except PageUp and PageDown. A handled key calls `preventDefault()`.

| Key | Source function | Notes |
| --- | --- | --- |
| ArrowRight / ArrowLeft | `focusNextDay` / `focusPreviousDay` | reversed when `directionOf(root)` is `rtl` |
| ArrowDown / ArrowUp | `focusNextRow` / `focusPreviousRow` | ±1 week; for a `days` duration a page |
| PageDown / PageUp | `focusNextSection()` / `focusPreviousSection()` | ±1 unit of the duration (a month for months; a week for weeks; a page for days) |
| Shift+PageDown / Shift+PageUp | `focusNextSection(true)` / `…(true)` | larger step: a year (months, years), a month (weeks), a page (days) |
| Home / End | `focusSectionStart` / `focusSectionEnd` | start or end of the focused month (week for week durations, visible range for day durations); ignored while `event.repeat` |
| Enter, Space | native `click` on the button | the controller does not handle them in `keydown` (CA-10) except to prevent an auto-repeated Enter |
| Tab, Shift+Tab, Escape | native | not handled; Escape propagates (a date picker's popup closes on it) |

Each move that changes the focused date raises one `ui-focus-request` (reason `keyboard`); a move that yields the same date (at a bound) raises none. Navigation works in read-only mode; a disabled calendar handles no keys. The directional keys are not typeahead and there is no wrapping.

### 5.6 Pointer, touch and pen

- One delegated `click` listener acts on `date` buttons it owns. The reason comes from the click's `PointerEvent.pointerType` (`touch`, `pen`, else `pointer`); a click with `detail === 0` is `keyboard` if the modality service (K04) last saw a key press, else `virtual`.
- A selectable date: `ui-value-request`, then (accepted or not) a `ui-focus-request` if the date differs from the focused date, then DOM focus follows the accepted focus. An unavailable date or any date in read-only mode: focus request only. A disabled date: native, nothing.
- The context menu is not suppressed (SD-11).
- Touch long-press behaviour and pointer drag selection do not exist in single and multiple calendars (they belong to range-calendar).

### 5.7 Generated-parts renderer (proposal P-1, off by default)

`generateParts` (attribute `generate-parts`) adds a **separate renderer** (`renderer.ts`) used by the view owner:

- It owns **all child nodes** of every `grid-header` and `grid-body` part and of the `month-picker` and `year-picker` parts. It creates `<tr>`, `<th data-ui-part="header-cell">`, `<td>` placeholders, `<td data-ui-part="cell" data-ui-key>` with one `<button type="button" tabindex="-1" data-ui-part="date">` and `<option>`s, writing text with `textContent`. It never touches a node outside those containers and never creates a container. Those containers must be empty at attach; content found there is replaced by the first render and is not restored.
- Identity: week, cell and option keys equal the descriptor keys; unchanged rows (same key and signature) are kept, so a re-render at a new revision reuses nodes by key and leaves focus on a kept cell undisturbed.
- Host content: the host supplies nothing but the containers; text is the descriptor's `text`.
- Acknowledgement: the renderer renders synchronously at each structural change and the view owner then acknowledges that revision itself, so no cell is ever focused before it exists. `ui-view-change` is still dispatched for observers; a host acknowledgement arriving afterwards is ignored as already acknowledged.
- Destroy removes the nodes it created (children of the four containers) and nothing else.
- Limits: the number of `grid` parts (and headings) is the host's; surplus descriptor grids are reported as in 2.4. The renderer does not localise the host's button labels.

### 5.8 Announcements (K17, D-005)

With a `status` part present, a persistent initially empty element, the controller writes `role="status"`, `aria-live="polite"`, `aria-atomic="true"` through the shared announcer and replaces its text. Two messages, as the source:

1. **Visible range**: when the accepted visible range's description changes (`rangeDescription` of the whole range) **and `focusWithin` is false** (a previous or next button press, a picker change, a host `update`).
2. **Selected date**: when the selected-date description changes to a non-empty text (user commit or accepted host change), then cleared after 4000 ms by a counted timer (source `announce(…, 'polite', 4000)`).

Neither is announced at attach. A repeated identical message is cleared and rewritten in the next animation frame (shared announcer). Without a `status` part nothing is announced and no live region is created.

### 5.9 Locale, calendar system, time zone, direction

- **Locale** = `options.locale`, else `localeOf(root)` (nearest `lang`, the document's, the browser's). It may carry a Unicode extension (`en-US-u-ca-hebrew`). The **display calendar** is `new DateFormatter(locale).resolvedOptions().calendar` passed to `createCalendar`; the **first day of the week** is the locale's (`startOfWeek` with `firstDayOfWeek` override); numerals follow the locale.
- **Time zone** = `options.timeZone`, else the zone of the first selected value if it is a `ZonedDateTime`, else the browser's (`getLocalTimeZone()`).
- **Today** = `today(timeZone)` read when the owner receives `INIT`, `UPDATE` or `REFRESH`; no timer re-evaluates it at midnight (source parity: it follows the next render). Tests move the controlled clock and call `refresh()`.
- **Direction** = `directionOf(root)` at each keydown and at refresh; it is also in the descriptor.
- A change of locale or calendar converts the focused date to the new calendar and re-centres the window (source); **selected values are never rewritten**: they are held as dates and re-expressed in the new display calendar for rendering, and emitted values keep the calendar they came in.
- Leap days, month lengths, eras and calendar-system edges (`null` placeholders) come from the library and are asserted at boundaries (CALENDAR-009).

### 5.10 Facts assumed from engine behaviour, to be measured before implementation

Not measured in this phase (no code was written): (a) `preventDefault()` on `mousedown` of a `<button>` keeps focus where it was in Chromium, Firefox and WebKit; (b) a keyboard-activated click has `detail === 0`; (c) in Chromium and Firefox the `click` event is a `PointerEvent` with `pointerType` `mouse`/`touch`/`pen`, and `''` for keyboard activation, and WebKit's click may be a `MouseEvent` (then the reason is `pointer`); (d) WebKit on macOS does not focus a button on mouse press (D-017, D-043), which the contract does not rely on; (e) disabling a focused button either blurs it without a `focusout` or leaves it focused until the next frame, so the controller observes before writing and does not wait for an event; (f) removing the focused node does not reliably dispatch `blur`/`focusout`, so recovery uses the observation in 5.3 rule 5. Each is asserted by a named case and any engine that disagrees is returned to the orchestrator rather than weakened.

## 6. State machines

Two flat owners are new. They never share state; they message each other through events, and read the other's snapshot only to decide whether an observed DOM fact is stale. Everything that changes state enters a transition; DOM listeners only report events; effects report what they observe as events.

| Owner | Machine ID | Count | Lifetime |
| --- | --- | --- | --- |
| element lifecycle | `element-lifecycle` (shared base, unchanged) | one per `ui-calendar` | until the element is garbage collected; not counted |
| model | `calendar` | one per `attachCalendar` | attach to destroy |
| view | `view` | one per `attachCalendar` | attach to destroy |
| previous and next | `button` (Button family, unchanged) | up to two per calendar, created by the `rebind` effect | with their parts |
| generated parts (P-1) | none: an effect of the view owner (5.7) | | |

There is no press, pointer or announcement machine: activation is the native `click` (CA-10), the announcer is the shared one, and the single timer it needs is an effect resource with a generation check (6.6).

### 6.1 Model owner (`calendar`)

States: `starting`, `active`, `stopped`.

Context: `options` (validated snapshot), `valueControlled`, `focusControlled`, `selectionMode` (fixed per attachment), `values` (accepted selection, raw `DateValue`s), `focused` (accepted focused date, display calendar), `start` (visible window start), `env` (`{locale, calendar, timeZone, direction, firstDay}` as last observed), `today`, `epoch` (increments on every `UPDATE`), `pending` (`{date, start} | null`, the page intent), `focusWithin`, `selectionText`, `rangeText` (last announced descriptions).

Events (data in braces): `INIT {options, env, today}`, `UPDATE {options, env, today}`, `REFRESH {env, today}`, `KEY {key, shift, direction}`, `CLICK {date, reason, originalEvent}`, `FOCUSED {date, originalEvent}`, `FOCUS_WITHIN {within}`, `PAGE {direction, originalEvent}`, `PICK {kind, id, originalEvent}`, `COMMIT_VALUE {values, reason, epoch}`, `COMMIT_FOCUS {date, start, reason, epoch}`, `RESYNC`, `FOCUS`, `DESTROY`.

Effects: `projectRoot` (root tokens and `role`, grid attributes, heading text, previous/next `disabled` and default names, picker `disabled` and default names, error part, announcer wiring), `rebind` (re-query parts, attach or destroy the two Button controllers, validate structure, rewire the announcer), `publish {reason}` (build the descriptor from this snapshot and send it to the view owner as `MODEL`), `requestValue`, `requestFocus`, `notifyChange`, `announce {text, clearAfter?}`, `wantFocus {kind}` (send `WANT_FOCUS` to the view owner), `mirrorFocus` (send `FOCUS_WITHIN`), `resync`, `release`.

Resources: the lifetime (attachment, `data-ui-root`, every owned attribute), the root listeners (6.6), the modality subscription, the Button attachments, the announcer and its timer, the first-view task (view owner).

| State | Event | Guard | Next | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| starting | `INIT` | options valid | active | `options`; both control modes and `selectionMode` fixed; `env`, `today`; `values` from `value` / `defaultValue`; `focused` = controlled `focusedValue`, else `defaultFocusedValue`, else first value, else today, each constrained; `start` by `selectionAlignment`; `epoch` 0; texts recorded without announcing | `projectRoot`, `rebind`, `mirrorFocus`, `publish {attach}`, `wantFocus {auto}` only if `autoFocus` | accepted |
| active | `UPDATE` | control mode or `selectionMode` equals the attachment's | active | new `options`, `env`, `today`; `values` = controlled `value` (else kept); `focused` = constrained controlled `focusedValue` (else the kept date, constrained); a changed calendar or locale converts `focused` and re-centres `start`; a changed `visibleDuration` or `selectionAlignment` re-aligns `start`; a focused date outside the window aligns it; `pending` kept only while its date equals `focused`, in which case its `start` is used; `epoch` + 1 | `projectRoot`, `rebind`, `publish {options}`, `announce` for a changed range (focus outside the grids) or a changed selection, `resync`, `wantFocus {follow}` when `focusWithin` and `focused` changed | accepted |
| active | `UPDATE` | the snapshot switches a control mode or `selectionMode` | active | none | none | rejected (`attachCalendar.update` throws and the element restores the last accepted snapshot, D-038) |
| active | `REFRESH` | `env` or `today` differs from the context | active | as `UPDATE` without options | `projectRoot`, `rebind`, `publish {refresh}`, announce as above | accepted |
| active | `REFRESH` | nothing observed differs | active | none | `rebind` (parts only) | accepted |
| active | `KEY` | calendar disabled | active | none | none | rejected (`disabled`) |
| active | `KEY` | a navigation key and the target date differs from `focused` | active | `pending := {date, start}` (start per the source's window rules) | `requestFocus {keyboard}` | accepted |
| active | `KEY` | not a navigation key, or the target equals `focused` (a bound) | active | none | none | ignored (`no movement`) |
| active | `CLICK` | calendar disabled, or the date is disabled | active | none | none | rejected (`disabled`) |
| active | `CLICK` | the date is unavailable, or `readOnly` | active | `pending := {date, start}` when it differs from `focused` | `requestFocus {reason}` when it differs | accepted (focus only) |
| active | `CLICK` | selectable and a normalised proposal exists | active | `pending` as above | `requestValue {values', date, reason}`, then `requestFocus {reason}` when the date differs from `focused` | accepted |
| active | `CLICK` | selectable but no available date can be proposed (`previousAvailableDate` is null) | active | none | none | ignored (`no available date`) |
| active | `FOCUSED` | the date button is enabled and its date differs from `focused` | active | `focusWithin := true`; `pending := {date, start}` | `mirrorFocus`, `requestFocus {focus}` | accepted |
| active | `FOCUSED` | same date | active | `focusWithin := true` | `mirrorFocus` | accepted |
| active | `FOCUS_WITHIN` | `within` differs | active | `focusWithin` | `mirrorFocus` | accepted |
| active | `FOCUS_WITHIN` | same | active | none | none | ignored |
| active | `PAGE` | calendar disabled, or that page's range is unavailable (`isPreviousVisibleRangeInvalid` / `isNextVisibleRangeInvalid`) | active | none | none | rejected (`page unavailable`) |
| active | `PAGE` | otherwise | active | `pending := {date: focused ± pageDuration constrained, start: aligned new start}` | `requestFocus {page}` | accepted |
| active | `PICK` | `id` names an item of the current picker | active | `pending := {date: item date, start}` | `requestFocus {picker}` | accepted |
| active | `PICK` | unknown id | active | none | `resync` (the select shows the accepted item again) | rejected (`unknown item`) |
| active | `COMMIT_VALUE` | uncontrolled and `epoch` equals the context's | active | `values`; `selectionText` | `projectRoot`, `publish {state}`, `notifyChange`, `announce` (selection description changed, non-empty) | accepted |
| active | `COMMIT_VALUE` | `epoch` differs (a host update intervened) | active | none | none | ignored (`stale commit`) |
| active | `COMMIT_VALUE` | `valueControlled` | active | none | none | rejected (`controlled value waits for the host`) |
| active | `COMMIT_FOCUS` | uncontrolled and `epoch` equals | active | `focused`; `start` = `pending.start` when `pending.date` equals the date, else the derived window start; `pending := null`; `rangeText` | `projectRoot`, `publish {navigate\|page\|picker}`, `announce` (range changed and focus outside the grids), `wantFocus {follow}` when `focusWithin` | accepted |
| active | `COMMIT_FOCUS` | stale epoch / `focusControlled` | active | none | none | ignored / rejected as for `COMMIT_VALUE` |
| active | `RESYNC` | none | active | none | `resync` (picker `value`s; DOM focus back onto the accepted date if focus is inside the grids on another one) | accepted |
| active | `FOCUS` | none | active | none | `wantFocus {handle}` | accepted |
| any | `DESTROY` | not already stopped | stopped | none | `release` | accepted |
| stopped | any | none | stopped | none | none | ignored (`stopped`) |

**Requests.** `requestValue` and `requestFocus` run the host callback or dispatch the DOM event (`emit` returns its boolean). If the request is not cancelled and the channel is uncontrolled, the runner sends `COMMIT_VALUE` / `COMMIT_FOCUS` carrying the epoch it was issued under. A `RESYNC` is queued after every request. A cancelled request sends neither a commit nor anything else. A controlled channel never commits: the host's later `update` is the acceptance.

**Reentrancy.** `emit`, the callbacks and `isDateUnavailable` call host code. Anything the host sends back (`update`, `refresh`, `destroy`) joins the owner's queue and is processed after the current step; a commit scheduled before such an `UPDATE` is stale by its epoch.

**Why the epoch and not a flag.** A listener may call `update({value})` synchronously and the request's own commit then arrives second: the epoch makes the host's value win without any "was cancelled" bookkeeping.

### 6.2 View owner (`view`)

States: `starting`, `awaiting` (a revision is issued and not acknowledged), `settled` (the current revision is acknowledged and its render scanned), `stopped`.

Context: `revision` (current, from the root's high-water mark), `emitted` (highest revision whose event was dispatched), `signature` (string of the structural parts of the descriptor), `view` (latest descriptor, may be ahead of the render), `reason`, `cells` (`Map<key, {td, button, date}>` from the last accepted scan), `focusWithin` (mirrored), `intent` (`null | 'follow' | 'auto' | 'handle' | 'recover' | 'button'`, the pending DOM focus intent), `generate` (P-1).

Events: `MODEL {view, signature, reason}`, `ACK {revision}`, `SCANNED {revision, cells}`, `SCAN_FAILED {revision, error}`, `REFRESH`, `WANT_FOCUS {kind}`, `FOCUS_WITHIN {within}`, `EMIT_DUE`, `DESTROY`.

Effects: `emit` (dispatch `ui-view-change` or call `onViewChange` for the current revision, only if `emitted < revision`; the first emission of an attachment is deferred to a counted task and then raises `EMIT_DUE`), `generate` (P-1: render the descriptor into the generated containers, then queue `ACK {revision}` for itself), `scan` (read the owned grids: validate keys and cells, build the `cells` map, report `SCANNED` or `SCAN_FAILED`), `project` (write every cell attribute and token, the tab stop, picker values), `applyFocus` (decide and perform DOM focus, 5.3), `fail {error}` (throw to the caller of `refresh`), `release`.

| State | Event | Guard | Next | Context change | Effects | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| starting | `MODEL` | first descriptor | awaiting | `revision := highWater(root) + 1`, `signature`, `view`, `reason` | `generate` if P-1, `emit` (deferred) | accepted |
| settled | `MODEL` | `signature` differs | awaiting | `revision + 1`; new `view`, `signature`, `reason`; `cells` kept (stale) | `emit`, `generate` if P-1 | accepted |
| awaiting | `MODEL` | `signature` differs (a render is pending) | awaiting | `revision + 1` (the pending render is superseded) | `emit`, `generate` if P-1 | accepted |
| settled | `MODEL` | `signature` unchanged (state only) | settled | `view` | `project`, `applyFocus` | accepted |
| awaiting | `MODEL` | `signature` unchanged | awaiting | `view` | none (applied at acknowledgement) | accepted |
| awaiting | `ACK` | `revision` equals the context's | settled | none | `scan` | accepted |
| awaiting | `ACK` | smaller than the context's | awaiting | none | none | ignored (`obsolete acknowledgement`) |
| awaiting | `ACK` | larger | awaiting | none | none | ignored (`unknown revision`) |
| settled | `ACK` | any | settled | none | none | ignored (`already acknowledged`) |
| settled | `SCANNED` | `revision` equals the context's | settled | `cells` | `project`, `applyFocus` | accepted |
| settled | `SCANNED` | older revision | settled | none | none | ignored (`superseded`) |
| settled | `SCAN_FAILED` | `revision` equals the context's | awaiting | none (the render is not acknowledged; the previous `cells` stay) | `fail {error}` | accepted (the error is thrown to the `refresh` caller) |
| settled | `REFRESH` | none | settled | none | `scan` | accepted |
| awaiting | `REFRESH` | none | awaiting | none | none (parts are rebound by the model owner; cells are not scanned, 2.4) | ignored (`render pending`) |
| awaiting, settled | `EMIT_DUE` | `emitted < revision` | same | `emitted := revision` | `emit` (now) | accepted |
| awaiting, settled | `EMIT_DUE` | `emitted >= revision` | same | none | none | ignored (`already emitted`) |
| awaiting, settled | `WANT_FOCUS` | none | same | `intent := kind` | `applyFocus` when settled | accepted |
| awaiting, settled | `FOCUS_WITHIN` | `within` false | same | `focusWithin := false`, `intent := null` | none | accepted |
| awaiting, settled | `FOCUS_WITHIN` | `within` true | same | `focusWithin := true` | none | accepted |
| any | `DESTROY` | not already stopped | stopped | `intent := null` | `release` | accepted |
| stopped | any | none | stopped | none | none | ignored (`stopped`) |

`applyFocus` is the only code that moves DOM focus into the grids. It reads `cells`, the live `document.activeElement` and the intent; it focuses a button only if that button is in `cells`, `isConnected`, enabled and the acknowledged render's key still names the target. When focus is observed to have been lost (5.3 rule 5) it sets the `recover` intent first. A successful focus clears the intent; an intent whose target is not yet rendered stays until the next `SCANNED`, `MODEL` (state), `WANT_FOCUS` or `FOCUS_WITHIN false`.

`scan` validates every owned `cell` (2.4): duplicate or missing keys, no `date` part, wrong element. It reads only nodes inside the owned `grid` parts, skips nested roots, and treats keys absent from the current descriptor as foreign.

**Effect order inside one step.** The commit hook (state projection of root-level fields) first; then the effects in the order listed. An acknowledgement therefore always runs `scan`; its `SCANNED` joins the queue and `project` and `applyFocus` follow, so projection can never run against an unscanned render.

### 6.3 Previous and next buttons (Button family, unchanged)

The `rebind` effect calls `attachButton(part, {onAction})` for each of `previous` and `next` and `destroy()` on a part that disappears or is replaced. `onAction` sends `PAGE {previous|next}` to the model owner. The model owner writes the native `disabled` and then calls the Button handle's `refresh()` so the Button's disabled observation is current. The Button controller owns the press phases, the `data-ui-state` tokens on the button and `type="button"` defaulting (Button contract). The calendar never reads press phases.

### 6.4 Lifecycle table (element and handle)

| Situation | Behaviour |
| --- | --- |
| initial attach | the lifetime and both owners start; `INIT`; the first `MODEL` issues revision 1 with the high-water mark; the first `ui-view-change` follows in a later task (CA-02); `data-ui-ready="true"` is set by the base when attachment succeeds, before the first render |
| complete options replacement | `UPDATE` (6.1); omitted fields revert to their defaults; a stale `isDateUnavailable` or `createCalendar` disappears at once; a structural change issues a new revision; an unchanged structure issues none |
| `refresh()` | re-observes locale (`lang`), time zone, direction and today (`REFRESH` to the model owner), rebinds parts (Buttons, announcer, pickers, error, headings), then `REFRESH` to the view owner (`scan`); never acknowledges |
| `refresh({viewRevision: n})` | `REFRESH` to the model owner (environment and parts), then `ACK {n}` to the view owner (6.2) |
| mutation of watched attributes or subtree | base MutationObserver schedules `refresh()`; watched extras: `lang`, `dir` (root and descendants) plus the base's `id`, `disabled`, `data-ui-part`, `data-ui-key`, `label`, `for`, `name`. The controller's own `disabled`, `tabindex`, `aria-*` and `data-ui-*` writes made outside element effects cause one idempotent extra refresh and no loop |
| structure | `partsComplete()` is "at least one owned `grid` part"; `structure()` returns `[]` (nothing reattaches): optional parts rebind in place, losing the last grid returns the element to waiting |
| disconnect | the base releases the handle: `preserve()` returns `{defaultValue: values, defaultFocusedValue: focused}` for the channels that are uncontrolled; both owners stop; every listener, the modality subscription, timers, Buttons and owned attributes are released; a pending render is discarded |
| reconnect | a new attachment: uncontrolled value and focused date return from `preserve()`; a new epoch; revisions continue after the previous high-water mark (CA-11); `autoFocus` applies again, as a source remount does; the host re-renders from the new descriptor |
| adoption into another document | `disconnectedCallback` then `connectedCallback`; the old document's modality subscription is released before the new one |
| idempotent `destroy()` | the second call has no effect; an old handle cannot mutate a later attachment on the same root; late `refresh`, `update` or `focus` calls on a destroyed handle are ignored (counted as late callbacks) |
| stale events | an `ui-view-change` acknowledgement, deferred task, timer or `click` that arrives after destroy finds a stopped owner and does nothing; a replacement attachment on the same root receives none of them |
| `update` with a control-mode or selection-mode switch | rejected (6.1) |

### 6.5 Native observations (read, never duplicated)

| Native fact | Read by | Used for |
| --- | --- | --- |
| `document.activeElement`, `root.contains(...)` | `applyFocus`, `scan` | recovery from lost focus; the focus-within sanity check (5.3) |
| `button.matches(':focus')` on previous and next before a `disabled` write | `projectRoot` | the `button` focus intent |
| `button.matches(':disabled')` | the Button controller (unchanged) | press suppression |
| `select.value` and `option` presence | `project`, `resync` | the picker value; the controller never trusts the browser's selection after a refused request |
| `lang`, `dir`, `getComputedStyle(root).direction` (via `localeOf`, `directionOf`) | the listener builds `env` | locale and direction |
| `Intl.DateTimeFormat().resolvedOptions()` | `env` | display calendar, default time zone |
| `today(timeZone)` (controlled clock in tests) | `INIT`, `UPDATE`, `REFRESH` | the `today` context and flags |
| `PointerEvent.pointerType`, `event.detail`, the modality service | the click listener | request reason |
| `event.key`, modifiers, `repeat`, `isComposing`, `defaultPrevented` | the keydown listener | key handling |

### 6.6 Resources

| Resource | Kind | Owner | Released |
| --- | --- | --- | --- |
| attachment `calendar`, attachments `button` ×≤2 | attachments | lifetime, rebind | destroy, part loss |
| machines `calendar/calendar`, `calendar/view`, `button/button` ×≤2 | machines | | destroy |
| root listeners: `keydown`, `click`, `mousedown`, `focusin`, `focusout`, `change` (6 delegated, none per cell) | listeners | lifetime | destroy |
| modality subscription | subscriptions, services (shared, reference counted per document) | lifetime | destroy |
| first-view task | timers (a message-channel task) | view owner effect, generation = revision | fired, superseded or destroy |
| selection-announcement clear timer (4000 ms) and the announcer's repeat frame | timers, frames | `announce` effect, generation counter | fired, replaced, `clear`, destroy |
| generated nodes (P-1) | none counted (DOM children) | renderer | destroy |
| the high-water `WeakMap` | not a resource (keyed by root, garbage collected) | module | n/a |

`expectReleased` after unmount must find no calendar, button or machine entry, no timer, frame, listener, subscription or service.

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic / native counterpart |
| --- | --- | --- | --- | --- |
| `ui-calendar` | `data-ui-ready="true\|false"` | attached, or waiting/failed | element lifecycle machine | none |
| root | `data-ui-state` tokens, canonical order, subset of `disabled readonly invalid empty` | `disabled`: `disabled` option; `readonly`: `readOnly` option; `invalid`: the effective invalid flag (option, or a selected date that is unavailable or outside min/max); `empty`: no selected date (zero dates; a focused date is irrelevant) | model owner | grid `aria-disabled`, `aria-readonly`; cells `aria-invalid` |
| root | `role="application"` (only if the host set none) | the source's group role | model owner | ARIA |
| `grid` | `role="grid"`, `aria-label`, `aria-labelledby`, `aria-readonly`, `aria-disabled`, `aria-multiselectable` | 5.4 | model owner | ARIA |
| `grid-header` | `aria-hidden="true"` | weekday names are already in each date's label | model owner | ARIA |
| `heading` | text; `aria-hidden="true"` | the month or range title | model owner | none |
| `cell` (`<td>`) | `data-ui-state` tokens, subset of `selected current disabled invalid` | `selected`: part of the accepted selection and selectable; `current`: the date is today in the time zone (`aria-current="date"` on the button); `disabled`: outside min/max or the visible range or the grid's month, or the calendar is disabled; `invalid`: part of an invalid selection | view owner `project` | `aria-selected`, `aria-disabled`, `aria-invalid` on the same `<td>` |
| `cell` | `data-ui-outside="true"` | outside the grid's month or outside the visible range (CA-05) | view owner | `disabled` token |
| `cell` | `data-ui-unavailable="true"` | `isDateUnavailable` returned true; focusable, not selectable | view owner | `aria-disabled="true"` |
| `date` (`<button>`) | `tabindex`, native `disabled`, `aria-disabled`, `aria-label`, `aria-current`, `aria-invalid`, `aria-describedby` | 5.1 | view owner | native and ARIA themselves |
| `previous`, `next` | native `disabled` | the previous or next range cannot be shown | model owner | the native attribute |
| month and year `select` | `value`, `disabled` | the focused date's item; the calendar is disabled | model owner and view owner | the native properties |
| `status` | text | the announced message | model owner | live region |
| `error` | `hidden`, `id` | shown while the effective invalid flag is true and the part has text | model owner | native `hidden` |

Not projected: `data-ui-activity` and `data-ui-result` (no operation), `open`, `expanded`, `checked`, `mixed`, `pressed` (native `:active`, CA-10), `highlighted`, `stale`, `dirty`, `touched`, `data-ui-focus-visible` (the DOM focus is on the date button, so `:focus-visible` is exact). No extension attribute is added. Existing CSS aliases: none required.

## 8. Style ownership

None. The controller writes no inline style property, no colour, font, border or transform; `hidden`, `disabled`, `tabindex` and `aria-*` are semantic attributes, not styling. `styleOwnership: []` in the spec. The generated renderer (P-1) writes no style either.

## 9. Acceptance matrix

Projects: **3** means Chromium, Firefox and WebKit with the same assertions. Every case is a named test in `packages/design-system/tests/browser/calendar.spec.js` whose title starts with its requirement ID. The spec uses `componentFile` with `entry: '/build/elements/calendar.js'`, `tags: ['ui-calendar']`, `verifyReleased: expectReleased`, `styleOwnership: []`, `controlledClock: true` and `contextOptions: {locale: 'en-US', timezoneId: 'America/New_York'}`. The controlled clock starts at 2026-01-01T12:00:00Z (+1 s); every date-sensitive case therefore has today = 2026-01-01 in New York and pins its focus (`defaultFocusedValue`) and zone explicitly, so no case depends on the real date. The reference month is **March 2026** (Sunday 1 March, 31 days; five rows with Sunday start, six with Monday start). Direct-attachment cases import `/build/behaviours/calendar.js`; form and button composition cases import `/build/elements/form.js` and `/build/elements/button.js` in the page. User input is real keyboard and pointer input (`page.keyboard.press`, `locator.press`, `pointerPress` from `support/input.js` for the pointer cases, D-047); keyboard is used wherever a requirement is not about the pointer. Engine differences are recorded in a comment and every case keeps an assertion for every engine; no case is skipped.

Fixtures. **F-EL**: `ui-calendar` as in 2.2 (previous and next with text, one heading, one grid, both pickers, status, error), uncontrolled, `defaultFocusedValue: '2026-03-11'`, and the host render function of 2.3 installed on `ui-view-change` in the `initialise` callback (before first connection). **F-2M**: F-EL with two `grid` parts, two `heading` parts and `visibleDuration: {months: 2}`. **F-CTL**: F-EL with `value` and `focusedValue` set and listeners on `ui-value-request` and `ui-focus-request` driven by a named policy recorded in `window.__log` (`accept` = update synchronously, `refuse` = cancel, `ignore` = do nothing, `late` = update in a later task). **F-DIR**: a plain `div` with the same parts and `attachCalendar`. **F-GEN**: F-EL with `generate-parts`, empty containers and no host render code. **F-STATIC**: a pre-rendered March 2026 grid in the markup with an acknowledging listener. `__log` entries record every `ui-value-request`, `ui-value-change`, `ui-focus-request` and `ui-view-change` (name, reason, value, revision); a root listener records the event order. "Focused date" below is observed as the `data-ui-key` of `document.activeElement`'s cell and as `calendar.focusedValue`. "Render" means the F-EL host render has run and acknowledged.

The cases are grouped by requirement. IDs 001 to 017 are the brief's; 101 onwards are new.

### CALENDAR-001 selection

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 001 ×4 | brief 001, 4.9 | single or multiple × empty or non-empty | F-EL with that mode and `defaultValue` empty or `2026-03-11` (multiple: `['2026-03-11','2026-03-12']`) | ready; `aria-multiselectable` iff multiple; the selected cells carry `aria-selected="true"` and the `selected` token and no other cell does; root `empty` token iff empty; `calendar.value` is `null`/a date (single) or `[]`/an array (multiple); no request and no change event at attach | 3 | `CALENDAR-001 <single\|multiple> <empty\|non-empty> initial state` (generated, 4) |
| 001 | brief 001 | single select by pointer, uncontrolled | `pointerPress` on March 20 | one `ui-value-request` (reason `pointer`, `iso` `2026-03-20`, `date` the same), then one `ui-value-change`, then one `ui-focus-request` (reason `pointer`); order request, change, focus-request; only March 20 is `aria-selected`; the value is the date object | 3 | `CALENDAR-001 a single pointer selection makes one request, one change and then moves focus` |
| 001 | brief 001 | single replaces | select March 12 then March 20 | the first loses `aria-selected` and the `selected` token; `calendar.value` is March 20 | 3 | `CALENDAR-001 selecting another date replaces a single selection` |
| 001 | brief 001 | re-select the selected date | `defaultValue 2026-03-11`, focus and press it | one `ui-value-request`; **no** `ui-value-change`, no focus request; still selected | 3 | `CALENDAR-001 re-selecting the selected date requests once and changes nothing` |
| 001 ×2 | brief 001, 5.5 | keyboard activation | focus March 12 by ArrowRight, press Enter; then Space on March 13 | each is one request (reason `keyboard`) and one change; the focus requests come only from the arrows | 3 | `CALENDAR-001 <Enter\|Space> selects the focused date` (generated, 2) |
| 001 | brief 001 | multiple toggles on and off | click March 12, 15, 12 | values after each click: `[12]`, `[12,15]`, `[15]`; insertion order kept; `ui-value-change` after each; `aria-selected` count follows | 3 | `CALENDAR-001 multiple selection toggles dates and keeps insertion order` |
| 001 | brief 001 | multiple clears to empty | one selected date, click it | request value `[]`, `iso` `[]`; value `[]`; root `empty` token returns | 3 | `CALENDAR-001 deselecting the last date yields an empty array` |
| 001 | brief 001 | equality across date classes | `defaultValue: [CalendarDateTime 2026-03-11T09:30]`; click March 11, then click March 12 | March 11 is recognised as selected (`isSameDay`) and toggles off; adding March 12 emits a date-time at 09:30 (time preserved) | 3 | `CALENDAR-001 date equality ignores time and the proposal keeps the existing time` |
| 001 | brief 001 | zoned values | `defaultValue: ZonedDateTime 2026-03-11T00:30[Asia/Tokyo]` while the browser zone is America/New_York (where that instant is March 10) | March 11 is the selected cell (the value's zone is used); an added date is emitted as a `ZonedDateTime` in Asia/Tokyo | 3 | `CALENDAR-001 a zoned value is selected on its own day and proposals stay zoned` |
| 001 | brief 001 | refusal, single | listener calls `preventDefault()` on `ui-value-request` | `aria-selected` unchanged, no `ui-value-change`; the focus request still follows for a different date | 3 | `CALENDAR-001 a cancelled uncontrolled request leaves the selection unchanged` |
| 001 | brief 001 | refusal, multiple | the same in multiple mode | the array is unchanged | 3 | `CALENDAR-001 a cancelled multiple request leaves the array unchanged` |
| 001 | 3.1 | attribute | `selection-mode="multiple"` and `default-focused-value` attributes only | multiple behaviour; toggling works | 3 | `CALENDAR-001 the selection-mode attribute selects multiple mode` |

### CALENDAR-002 keyboard navigation

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 002 ×4 | 5.5 | arrows | focus March 11, then ArrowRight, ArrowLeft, ArrowDown, ArrowUp (fresh fixture per key) | focused March 12, 10, 18, 4; DOM focus on that button; one `ui-focus-request` (reason `keyboard`); no value request; `aria-selected` unchanged | 3 | `CALENDAR-002 <ArrowRight\|ArrowLeft\|ArrowDown\|ArrowUp> moves the focused date` (generated, 4) |
| 002 | 5.5, 2.3 | across a month boundary | focus March 31, ArrowRight; then ArrowLeft from March 1 | the window moves; a new revision is issued; focus lands on April 1 only after the render is acknowledged and then on its button; never on a removed node (`document.activeElement` is a connected date button) | 3 | `CALENDAR-002 arrow keys cross month boundaries and focus the rendered cell` |
| 002 ×3 | 5.5 | PageDown, PageUp, month-end clamp | March 11 PageDown / PageUp; January 31 PageDown | April 11; February 11; February 28 | 3 | `CALENDAR-002 <PageDown\|PageUp\|PageDown at month end> moves by one month` (generated, 3) |
| 002 ×3 | 5.5 | Shift+Page | Shift+PageDown, Shift+PageUp from March 11 2026; Shift+PageDown from 2028-02-29 | 2027-03-11; 2025-03-11; 2029-02-28 | 3 | `CALENDAR-002 <Shift+PageDown\|Shift+PageUp\|Shift+PageDown on a leap day> moves by one year` (generated, 3) |
| 002 ×2 | 5.5 | Home and End | Home, End from March 11 | March 1; March 31 | 3 | `CALENDAR-002 <Home\|End> moves to the start or end of the month` (generated, 2) |
| 002 | 5.5 | Home auto-repeat | `keyboard.down('End')` twice without releasing | one `ui-focus-request` | 3 | `CALENDAR-002 a held Home or End moves once` |
| 002 | 5.5 | arrow auto-repeat | hold ArrowRight for three keydowns | three requests, March 14 | 3 | `CALENDAR-002 a held arrow key repeats` |
| 002 ×4 | 5.5 | modified keys not handled | Control, Alt, Meta, Shift with ArrowRight | no request, focus unchanged, `event.defaultPrevented` false at a later listener | 3 | `CALENDAR-002 <Control\|Alt\|Meta\|Shift>+ArrowRight is not handled` (generated, 4) |
| 002 | 5.5, 5.9 | RTL | `dir="rtl"` on the root, `locale: 'ar-EG'`; ArrowLeft then ArrowRight | ArrowLeft moves to the next day, ArrowRight to the previous | 3 | `CALENDAR-002 arrow keys follow the writing direction` |
| 002 | 5.5 | week duration | `visibleDuration {weeks: 2}`, `firstDayOfWeek: 'mon'`; ArrowDown, PageDown, Shift+PageDown, Home, End | ±1 week; ±1 week; ±1 month; Monday; Sunday of the focused week | 3 | `CALENDAR-002 a week duration moves by weeks and sections` |
| 002 | 5.5 | day duration | `visibleDuration {days: 5}`; ArrowDown, PageDown | a page (5 days) each; Home and End are the visible start and end | 3 | `CALENDAR-002 a day duration pages with the vertical keys` |
| 002 | 5.9 | calendar arithmetic | `locale: 'en-US-u-ca-hebrew'`, focus a day with display `day` 15; PageDown, PageUp | the display-calendar day number stays 15 and the heading changes by one Hebrew month (never a Gregorian month) | 3 | `CALENDAR-002 paging follows the display calendar's months` |
| 002 ×3 | 5.5 | keys on other targets | ArrowRight on `next`; on the month select; Home on the year select | no focus request; the select changes natively; the button keeps focus | 3 | `CALENDAR-002 navigation keys act only on date buttons` (generated, 3) |
| 002 | 5.5 | disabled and read-only | `disabled` then `readOnly` | disabled: no key handled and no focusable date; read-only: navigation works, no value request | 3 | `CALENDAR-002 navigation is off when disabled and works when read-only` |
| 002 | 5.5 | held Enter | multiple mode; hold Enter on March 12 (three keydowns) | one request and one toggle | 3 | `CALENDAR-002 a held Enter activates once` |

### CALENDAR-003 focus without selection and the controlled channels

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 003 | brief 003 | focus moves select nothing | arrows, Home, End, Page keys, previous and next buttons, a picker | no `ui-value-request`; `aria-selected` and `calendar.value` unchanged | 3 | `CALENDAR-003 moving focus never changes the selection` |
| 003 | brief 003 | uncontrolled focus refusal | listener cancels `ui-focus-request`; ArrowRight | the focused date and the tab stop are unchanged; DOM focus stays; one request | 3 | `CALENDAR-003 a cancelled uncontrolled focus request moves nothing` |
| 003 | brief 003 | controlled value, refused | F-CTL policy `refuse` or `ignore`; click March 20 | one request; `aria-selected`, root `empty`, `calendar.value` unchanged; no `ui-value-change`; the focus request for the pressed date is separate | 3 | `CALENDAR-003 a refused controlled selection changes nothing` |
| 003 | brief 003 | controlled value, accepted synchronously | policy `accept` (`update({value})` inside the listener) | the selection updates once; still no `ui-value-change`; no second request | 3 | `CALENDAR-003 a synchronously accepted controlled selection updates once` |
| 003 | brief 003 | controlled value, accepted late | policy `late` | nothing changes until the later `update`; then it does, with no event | 3 | `CALENDAR-003 a late controlled acceptance applies when it arrives` |
| 003 | brief 003 | controlled focus, refused | `focusedValue` set; policy `ignore`; ArrowRight | DOM focus stays on March 11's button; `calendar.focusedValue` unchanged; the tab stop is unchanged | 3 | `CALENDAR-003 a refused controlled focus request keeps focus where it was` |
| 003 | brief 003 | controlled focus, replaced externally | `update({focusedValue: '2026-05-02'})` with focus inside the grids, then again with focus outside | inside: window moves, a new revision, DOM focus follows after the render; outside: window moves, nothing is focused | 3 | `CALENDAR-003 an external focused date replaces the controlled one and focus follows only from inside` |
| 003 | brief 003 | DOM focus on a different date, controlled | `focus()` on March 15's button (programmatic), policy `ignore` | one request (reason `focus`); focus returns to the accepted date's button at `RESYNC` | 3 | `CALENDAR-003 a refused focus move returns DOM focus to the accepted date` |
| 003 ×2 | 4.9 | independent channels | controlled value with uncontrolled focus; uncontrolled value with controlled focus | each channel behaves by its own mode; a request on one never touches the other | 3 | `CALENDAR-003 value and focus control modes are independent (<value controlled\|focus controlled>)` (generated, 2) |

### CALENDAR-004 bounds, availability, read-only, invalid, disabled

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 004 | brief 004 | min and max | `minValue 2026-03-05`, `maxValue 2026-03-25` | dates outside: native `disabled`, `aria-disabled`, `disabled` token, no click or focus; the bounds' labels end "First available date" and "Last available date"; previous and next are disabled once the day before the start / after the end is outside the bounds | 3 | `CALENDAR-004 min and max disable dates and label the bounds` |
| 004 | brief 004 | keyboard stops at the bounds | ArrowLeft at March 5; End; PageUp | focus stays on a legal date; the Page move is constrained to the bound; no request when nothing moves | 3 | `CALENDAR-004 keyboard movement is constrained to min and max` |
| 004 | brief 004 | focus constrained | `defaultFocusedValue: '2026-01-01'` with `minValue 2026-03-05`; then `update({minValue: '2026-03-20'})` | focused is March 5, then March 20, silently (no request); a new `ui-view-change` shows the focused date | 3 | `CALENDAR-004 the focused date is constrained into min and max without a request` |
| 004 | brief 004 | unavailable versus disabled | `isDateUnavailable`: weekends | weekend dates: focusable (`tabindex`, not native `disabled`), `aria-disabled="true"`, `data-ui-unavailable`; weekdays enabled; outside-month dates disabled; Tab reaches only the tab stop | 3 | `CALENDAR-004 unavailable dates stay focusable and disabled dates do not` |
| 004 | brief 004 | unavailable focus does not select | click and Enter on a weekend date | no `ui-value-request`; one `ui-focus-request`; not selected; Space likewise | 3 | `CALENDAR-004 an unavailable date can be focused but not selected` |
| 004 | brief 004 | unavailable in multiple mode | the same in multiple mode | no toggle | 3 | `CALENDAR-004 unavailable dates cannot be toggled in multiple mode` |
| 004 | brief 004 | arrows pass through unavailable | ArrowRight across a weekend | focus lands on each unavailable date | 3 | `CALENDAR-004 keyboard focus moves through unavailable dates` |
| 004 | 4.2 | a selected date becomes unavailable | select March 12, then `update` makes it unavailable | no `aria-selected` and no `selected` token on it; `calendar.value` still holds it; the effective invalid flag is true | 3 | `CALENDAR-004 a selected date that becomes unavailable is shown unselected and invalid` |
| 004 | brief 004 | read-only | `readOnly` | root `readonly` token, grid `aria-readonly`; click: one focus request, no value request; Enter: nothing; navigation works; pickers and previous and next work | 3 | `CALENDAR-004 a read-only calendar navigates and focuses but selects nothing` |
| 004 | brief 004 | disabled | `disabled` | root `disabled` token, grid `aria-disabled`; every date, picker and previous and next disabled; Tab skips it; re-enabling restores one tab stop | 3 | `CALENDAR-004 a disabled calendar disables every control and recovers` |
| 004 | brief 004 | invalid option | `invalid`, with a visible error part | root `invalid` token; the error part has no `hidden`, has an `id`; selected cells `aria-invalid` and `aria-describedby` the error id; clearing `invalid` hides it again | 3 | `CALENDAR-004 invalid shows the error part and marks the selected cells` |
| 004 | brief 004 | invalid derived from range | `value` outside min and max | effective invalid without the option; cells invalid; still selectable elsewhere | 3 | `CALENDAR-004 a selection outside the bounds is invalid but does not block selection` |
| 004 | brief 004 | availability change | `update` with a new `isDateUnavailable`; with it omitted | cell projections follow with no new revision; omitted reverts to all available | 3 | `CALENDAR-004 a replaced availability callback reprojects without a render` |

### CALENDAR-005 visible duration, paging and alignment

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 005 | brief 005 | default one month | F-EL | one grid; `visibleStart` 2026-03-01, `visibleEnd` 2026-03-31; one heading "March 2026" | 3 | `CALENDAR-005 the default shows one month` |
| 005 ×2 | brief 005 | two and three months | F-2M and a three-grid fixture | `grids.length`; each grid's `start`; headings per grid; the host renders each grid part | 3 | `CALENDAR-005 <two\|three> months render one grid each` (generated, 2) |
| 005 ×2 | brief 005 | pageBehavior | two months; click next, then previous | `visible` (default): the window moves by two months; `single`: by one | 3 | `CALENDAR-005 pageBehavior <visible\|single> pages by the right unit` (generated, 2) |
| 005 ×3 | brief 005 | selectionAlignment | three months, focus 2026-03-11 | `start`: Mar–May; `center`: Feb–Apr; `end`: Jan–Mar | 3 | `CALENDAR-005 selectionAlignment <start\|center\|end> positions the window` (generated, 3) |
| 005 | brief 005 | alignment, even duration | two months, `center` | the window is March–April (the source's even-duration rule) | 3 | `CALENDAR-005 center alignment of an even duration starts on the focused month` |
| 005 ×2 | brief 005 | weeks and days | `{weeks: 2}`; `{days: 3}` | two week rows, no outside-month cells; three columns starting at the visible start | 3 | `CALENDAR-005 a <weeks\|days> duration renders its own shape` (generated, 2) |
| 005 | 2.4 | years | `{years: 1}` with twelve grid parts | twelve grids, January to December | 3 | `CALENDAR-005 a year duration renders one grid per month` |
| 005 | brief 005 | window follows focus | two months, arrow from the last visible date | the window shifts by the source's `alignStart`; a new revision | 3 | `CALENDAR-005 moving focus past the window shifts it` |
| 005 | brief 005 | bounds constrain the window | three months, `selectionAlignment: 'end'`, `minValue 2026-03-15` (unconstrained the window would start in January) | the window starts in March | 3 | `CALENDAR-005 min and max constrain the window start` |
| 005 | brief 005 | previous and next availability | `minValue` in March | previous is `disabled` while March is the first month; next enabled; `view.previous.available` false | 3 | `CALENDAR-005 previous and next are disabled at the bounds` |

### CALENDAR-006 grid layout

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 006 ×3 | brief 006 | weekday style | `weekdayStyle` `narrow`, `short`, `long`, `locale en-US` | header texts `S M T W T F S`, `Sun … Sat`, `Sunday … Saturday`; `long` is also the `abbr`; the header is `aria-hidden` | 3 | `CALENDAR-006 weekdayStyle <narrow\|short\|long> sets the header text` (generated, 3) |
| 006 ×7 | brief 006 | first day of week | `firstDayOfWeek` `sun` … `sat` | the first header is that weekday; the first week row starts on that weekday; the row count for March 2026 is 5 for `sun` and 6 for `mon` | 3 | `CALENDAR-006 firstDayOfWeek <day> starts the week` (generated, 7) |
| 006 | brief 006 | fixed week count | `weeksInMonth: 6`; `4` | six rows with trailing outside dates; four rows (the rest of the month is not rendered) | 3 | `CALENDAR-006 weeksInMonth fixes the row count` |
| 006 | brief 006 | adjacent-month dates | March 2026 | Feb 22–28 and Apr 1–4 are `data-ui-outside`, native `disabled`, `disabled` token, not focusable, not selectable, never the tab stop | 3 | `CALENDAR-006 adjacent-month dates are present but disabled` |
| 006 | brief 006 | repeated dates across grids | F-2M | March 29–31 appear in both grids with different keys; exactly one date button in the calendar has `tabindex="0"`; no duplicate `id` in the document; selecting March 31 selects only the in-month occurrence | 3 | `CALENDAR-006 a date shown in two grids has one tab stop and one selected cell` |
| 006 | brief 006 | keys and weeks | F-2M | cell keys unique across the calendar; week keys unique; every key matches the 2.4 format | 3 | `CALENDAR-006 keys are unique and stable` |
| 006 | 4.4 | calendar edge placeholders | `defaultFocusedValue: '9999-12-31'` | trailing `null` cells render as empty `<td>`; next is disabled | 3 | `CALENDAR-006 the end of the calendar system renders placeholders` |

### CALENDAR-007 today

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 007 | brief 007 | independent of selection and focus | focus March 11 in a calendar showing January 2026 with March 11 selected | January 1 has the `current` token and `aria-current="date"`; the selected and focused dates are elsewhere and have neither | 3 | `CALENDAR-007 today is independent of the selected and focused dates` |
| 007 | brief 007 | label | today, selected today | label `Today, Thursday, January 1, 2026`; selected: `Today, Thursday, January 1, 2026 selected` | 3 | `CALENDAR-007 the label states today and selected` |
| 007 | brief 007 | clock | `suite.advance(24 h)` then `refresh()` | the `current` token moves to January 2; no new revision | 3 | `CALENDAR-007 today moves on refresh without a new render` |
| 007 | 5.9 | no timer | advance 24 h without a refresh | the projection is unchanged | 3 | `CALENDAR-007 nothing re-evaluates today on its own` |
| 007 | 5.9 | time zone | `timeZone 'Pacific/Auckland'` versus `'America/New_York'` at the same instant | today is January 2 and January 1 | 3 | `CALENDAR-007 today follows the time zone` |
| 007 | brief 007 | today not visible | visible month is March | no cell has `current` | 3 | `CALENDAR-007 no date is current when today is not visible` |

### CALENDAR-008 heading, month picker and year picker

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 008 | brief 008 | heading text | F-EL, next, previous | text `March 2026`, `April 2026`, `March 2026`; `aria-hidden="true"`; written once per change (no extra mutation) | 3 | `CALENDAR-008 the heading shows the visible month and hides from assistive technology` |
| 008 | brief 008 | heading format | `headingFormat {month: 'short', year: '2-digit'}`; `{day: 'numeric'}` with weeks | `Mar 26`; the day appears for a week duration | 3 | `CALENDAR-008 headingFormat controls the heading text` |
| 008 | brief 008 | headings per grid | F-2M with two headings; with one heading | per grid: `March 2026`, `April 2026`; one heading: the range title | 3 | `CALENDAR-008 headings follow their grids or show the range title` |
| 008 | brief 008 | month picker items | F-EL | twelve items; `value` is the focused month; the select shows it | 3 | `CALENDAR-008 the month picker lists the months and shows the focused one` |
| 008 | brief 008 | month picker change | `selectOption` April | one `ui-focus-request` (reason `picker`, `2026-04-11`); no value request; the window moves; the heading changes | 3 | `CALENDAR-008 choosing a month moves focus and not the selection` |
| 008 | brief 008 | year picker window | focus 2026 | twenty items 2016 to 2035; `value` is the focused year's id | 3 | `CALENDAR-008 the year picker shows twenty years by default` |
| 008 | brief 008 | year picker boundaries | `minValue 2020-01-01` and `maxValue 2030-12-31`; `visibleYears` 5 and 21 | the window never leaves 2020–2030; the counts follow `visibleYears`; with both bounds the list is clamped | 3 | `CALENDAR-008 the year picker respects bounds and visibleYears` |
| 008 | brief 008 | year picker change | choose 2030 | one focus request `2030-03-11` (reason `picker`); selection unchanged | 3 | `CALENDAR-008 choosing a year moves focus and not the selection` |
| 008 | 4.6 | pickers own no value | picker changes, refused or accepted, controlled or not | `calendar.value` and `aria-selected` never change; no `ui-value-request` | 3 | `CALENDAR-008 the pickers never create a second selected value` |
| 008 | 5.2 | refused picker change | cancel the focus request | the select returns to the accepted item | 3 | `CALENDAR-008 a refused picker change restores the select` |
| 008 | 5.4 | picker names | selects with no name, then with `aria-label`, then with a `<label>` | a localised `aria-label` written only for the first; removed again when the host adds a name | 3 | `CALENDAR-008 default picker names yield to host names` |
| 008 | 4.6 | disabled and read-only | `disabled`, then `readOnly` | pickers disabled in the first, working in the second | 3 | `CALENDAR-008 the pickers follow disabled but not read-only` |

### CALENDAR-009 locale, calendar system, zones and boundaries

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 009 ×4 | brief 009 | locales | `en-US`, `de-DE`, `ja-JP`, `ar-EG` | first weekday Sunday, Monday, Sunday, Saturday; localised weekday and month text; `ar-EG` day text uses Arabic-Indic numerals; direction recorded in the descriptor | 3 | `CALENDAR-009 locale <en-US\|de-DE\|ja-JP\|ar-EG> sets week start, text and numerals` (generated, 4) |
| 009 | brief 009 | locale change keeps dates | select March 11, then `update({locale: 'de-DE'})` | `calendar.value`, the selected ISO and the focused ISO are unchanged; labels and headers change; a new revision with reason `options`; no events | 3 | `CALENDAR-009 changing locale does not change committed dates` |
| 009 | brief 009 | `lang` | change `lang` on the root, then `refresh()` | the locale updates; an ancestor `lang` change is only seen after `refresh()` | 3 | `CALENDAR-009 lang drives the locale at the next refresh` |
| 009 ×4 | brief 009 | calendar systems | locales with `-u-ca-hebrew`, `-u-ca-japanese`, `-u-ca-buddhist`, `-u-ca-islamic-umalqura` | `view.calendar` equals the identifier; cell `day` follows that calendar; the heading is non-empty and not the Gregorian month; the selected date's ISO stays Gregorian | 3 | `CALENDAR-009 the <hebrew\|japanese\|buddhist\|islamic> calendar system displays and navigates` (generated, 4) |
| 009 | brief 009 | emitted calendar | `defaultValue` a Hebrew-calendar `CalendarDate`; select another date | the request value's `calendar.identifier` is `hebrew`; its ISO is Gregorian | 3 | `CALENDAR-009 emitted values keep the calendar of the existing value` |
| 009 ×3 | brief 009 | leap day and month ends | focus 2028-02-29; select it; PageDown from 2026-01-31; PageUp from 2026-03-31 | 29 February is selectable; February 28; February 28 | 3 | `CALENDAR-009 leap days and month ends land on legal dates` (generated, 3) |
| 009 | brief 009 | Hebrew leap year | focus 2024-02-15 versus 2025-02-15 in the Hebrew calendar | the month picker has thirteen items, then twelve | 3 | `CALENDAR-009 the month picker follows months per year of the calendar system` |
| 009 | brief 009 | Japanese era | focus 2019-04-30, ArrowRight; the year picker around 2019 | 2019-05-01 is focused (the era changes); picker item ids are indexes and choosing one focuses its date | 3 | `CALENDAR-009 an era change inside a window is navigable and the picker id is an index` |
| 009 | brief 009 | zoned value | `ZonedDateTime` value 2026-03-11T00:30 in Asia/Tokyo with the browser zone New York | the selected cell is March 11; `view.timeZone` is Asia/Tokyo; today is evaluated in Tokyo | 3 | `CALENDAR-009 a zoned value fixes the displayed time zone` |
| 009 | 3.1 | `createCalendar` | a factory that records identifiers and returns the library's | called with the resolved identifier; swapping it reconverts the focus | 3 | `CALENDAR-009 createCalendar receives the display calendar identifier` |
| 009 | 5.9 | calendar change keeps focus date | switch locale to a Hebrew calendar while focused | the focused ISO is unchanged; the window re-centres on it | 3 | `CALENDAR-009 switching calendar system keeps the focused date` |

### CALENDAR-010 the view protocol

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 010 | brief 010, 2.3 | descriptor schema | F-EL after the first render | `view` has every field of 2.3 with the stated types; deep-frozen; ISO dates; `focusedCell` names a cell of the grid; keys unique and in the specified format | 3 | `CALENDAR-010 the descriptor has the specified shape and is read-only` |
| 010 | CA-02 | first emission is later | connect the element with a listener already attached | no `ui-view-change` is dispatched during the connection call; `calendar.view` is available at once; the event arrives with reason `attach`, revision 1 | 3 | `CALENDAR-010 the first descriptor is delivered after attachment and can be pulled` |
| 010 | CA-02 | late listener | add the listener after the first task, use the pull | `calendar.view` renders and acknowledges the same revision | 3 | `CALENDAR-010 a late listener pulls the current descriptor` |
| 010 | brief 010, 2.3 | nothing before acknowledgement | a host that renders but never acknowledges; then `refresh()`; then `refresh({viewRevision})` | before the acknowledgement: no `tabindex="0"`, no `aria-selected`, no cell token, no focus; plain `refresh()` changes nothing; the matching acknowledgement projects everything | 3 | `CALENDAR-010 only a matching acknowledgement projects and plain refresh does not` |
| 010 ×4 | brief 010 | acknowledgement validity | acknowledge `revision + 1`, `0`, a negative number, and a smaller revision after a newer one is issued | each is ignored (no projection) except that invalid numbers throw `TypeError`; the right one still works afterwards; a repeated acknowledgement does nothing | 3 | `CALENDAR-010 an <unknown\|zero\|negative\|obsolete> acknowledgement is ignored` (generated, 4) |
| 010 | brief 010 | stale render delivered late | capture revision r; trigger r+1 (next); render and acknowledge r+1; then the host renders r's descriptor again and calls `refresh({viewRevision: r})` | the acknowledgement is ignored; no cell of r is projected or focused; the previous projection of r+1 stays on cells that still exist | 3 | `CALENDAR-010 a stale render and its acknowledgement cannot take effect` |
| 010 | 2.3 rule 4 | superseded render | two structural changes (next, next) before the first is rendered | revisions r+1 and r+2; acknowledging r+1 is ignored; acknowledging r+2 projects; focus moves once | 3 | `CALENDAR-010 a superseded render is never acknowledged` |
| 010 | brief 010, 5.3 | focus waits for the render | ArrowRight from March 31 with a host that renders after two microtasks | until the acknowledgement `document.activeElement` is the previous focused button or `body` and never a node of the old render marked focused by the controller; after it, the April 1 button | 3 | `CALENDAR-010 focus is not applied to a cell that has not been rendered` |
| 010 | CA-01 | state-only changes issue no revision | select a date; move within the month; replace `isDateUnavailable`; `update({invalid: true})`; advance the clock and refresh | `revision` unchanged; no `ui-view-change`; DOM projections change | 3 | `CALENDAR-010 state changes are projected without a new revision` |
| 010 ×3 | CA-01 | structural changes issue one | `update` with a new `weekdayStyle`, `locale` or `visibleDuration` | each issues exactly one revision with reason `options` | 3 | `CALENDAR-010 <weekdayStyle\|locale\|visibleDuration> changes issue one revision` (generated, 3) |
| 010 | brief 010 | contiguous revisions | six structural changes | revisions are consecutive, strictly increasing | 3 | `CALENDAR-010 revisions increase by one` |
| 010 | brief 010 | event shape | listen on the host and on `document` | the event bubbles, is composed, is not cancelable; the detail is exactly `{view, revision, reason}`; an `update` with the same structure dispatches none | 3 | `CALENDAR-010 ui-view-change bubbles, is not cancelable and carries view, revision and reason` |
| 010 | brief 010 | the plain-JavaScript renderer | F-EL | one `<tr>` per week, seven cells per row, a header row, every cell button has `tabindex="-1"` before and the controller's attributes after; counts equal the descriptor's | 3 | `CALENDAR-010 the plain-JavaScript host renderer produces a complete grid` |
| 010 | brief 010 | host handler throws | the `ui-view-change` listener throws; consume the error; render and acknowledge later | the owner is unaffected; a later acknowledgement of the same revision works | 3 | `CALENDAR-010 a throwing view listener does not corrupt the protocol` |
| 010 | 3.1 | direct attachment | F-DIR with `onViewChange` and `handle.refresh({viewRevision})` | the same protocol; the callback is not called before `attachCalendar` returns | 3 | `CALENDAR-010 direct attachment uses the same protocol` |
| 010 | 2.4 | malformed render | the host renders a duplicate cell key, then a missing key, then a `date` part that is a `<div>` | `refresh({viewRevision})` throws `CollectionError` / `TypeError` naming the problem; nothing is projected or focused; correcting the render and acknowledging again works | 3 | `CALENDAR-010 a malformed render is refused and recoverable` |

### CALENDAR-011 focus recovery

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 011 | brief 011, 5.3 | focused cell removed by a window change | focus inside, ArrowRight from March 31 so the render removes the focused node | after the acknowledgement focus is on April 1's button; `document.activeElement` is never left on `body` once the render settled | 3 | `CALENDAR-011 focus follows to the rendered cell after a window change` |
| 011 | brief 011 | focused cell disabled | `update({minValue: '2026-03-20'})` while focus is on March 11 | the focused date becomes March 20 silently; focus moves to its button (the previous node is disabled) | 3 | `CALENDAR-011 a focused date that becomes disabled hands focus to the constrained date` |
| 011 | brief 011 | host omits the focused cell | the host renders without the focused date's cell | focus goes to the nearest rendered enabled date (smaller distance, earlier on ties); one `ui-focus-request` (reason `focus`); `calendar.focusedValue` follows once accepted | 3 | `CALENDAR-011 a missing focused cell is replaced by the nearest rendered enabled cell` |
| 011 | brief 011 | nothing rendered is enabled | every rendered date disabled | no focus is forced; `focusWithin` clears; no error | 3 | `CALENDAR-011 recovery gives up quietly when no cell can take focus` |
| 011 | 5.3 | focus outside | focus on the outside sentinel while the calendar re-renders | focus stays on the sentinel | 3 | `CALENDAR-011 a render never steals focus from outside` |
| 011 | brief 011, 5.3 | previous disabled while focused | min at the start of March, focus `previous`, press Enter so the range becomes unavailable | the button becomes disabled; focus moves to the focused date's button | 3 | `CALENDAR-011 a previous button that becomes disabled hands focus to the grid` |
| 011 | brief 011 | whole calendar disabled while focused | `update({disabled: true})` with focus on a date | no focus is placed on a disabled node; no error; re-enabling does not steal focus | 3 | `CALENDAR-011 disabling the calendar while focused is handled quietly` |

### CALENDAR-012 initialisation, readiness and upgrade

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 012 | brief 012 | markup by `innerHTML` | the 2.2 markup | `data-ui-ready="true"`; the root has `role="application"`; the grid is `getByRole('grid', {name: 'Appointment date, March 2026'})`; previous and next are buttons named from their text; date buttons are named like `Wednesday, March 11, 2026 selected`; gridcells are found by role; the `th` row is hidden | 3 | `CALENDAR-012 plain markup initialises with accessible names and relationships` |
| 012 | 3.1 | scalar attributes | `selection-mode`, `default-value`, `default-focused-value`, `min-value`, `max-value`, `page-behavior`, `selection-alignment`, `first-day-of-week`, `weeks-in-month`, `weekday-style`, `visible-years`, `locale`, `time-zone`, `disabled`, `read-only`, `invalid`, `auto-focus` | each reaches its option (observed through the descriptor and the projections); a later attribute change updates through the owner; an invalid enum or number is treated as absent | 3 | `CALENDAR-012 every scalar attribute reaches its option` |
| 012 | brief 012 | precedence | the same field as a property and an attribute | the property wins at first attachment; later attribute changes update; a later `.options` assignment is a new snapshot | 3 | `CALENDAR-012 option precedence follows property, attribute, default` |
| 012 | brief 012 | upgrade | an unregistered test tag with `options` assigned before registration, then register a subclass of the exported class | the options and a `defaultValue` apply; the same recovery path as the production tag | 3 | `CALENDAR-012 properties assigned before upgrade are recovered` |
| 012 | 2.4 | missing grid, then added | markup without a grid part; append one | waiting (`data-ui-ready="false"`, no error) then ready | 3 | `CALENDAR-012 a missing grid waits and then attaches` |
| 012 | brief 012 | pre-rendered markup | F-STATIC | after the host acknowledges, the cells carry the owned attributes; before it they do not | 3 | `CALENDAR-012 a pre-rendered grid is adopted only through the acknowledgement` |
| 012 | 5.4 | `aria-labelledby` | root `aria-labelledby` pointing at a visible label | the grid has `aria-labelledby` with its own id first and an `aria-label` of the range | 3 | `CALENDAR-012 aria-labelledby is composed with the range description` |
| 012 | 5.4 | default names | text-less previous and next, unnamed selects | a localised `aria-label` on each; none on named ones | 3 | `CALENDAR-012 default names are written only where the host gave none` |
| 012 | brief 012 | no stylesheet | any fixture | no `style` attribute is written anywhere (the harness checks); `data-ui-state` and `aria-*` carry the state | 3 | `CALENDAR-012 the unstyled calendar exposes its state without styling` |

### CALENDAR-013 option replacement, part replacement and boundaries

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 013 | brief 013 | complete replacement | set `minValue`, `isDateUnavailable` and `readOnly`, then assign `{}` | the bound, the callback and read-only disappear at once (cells, buttons, tokens); omitted `value` stays uncontrolled | 3 | `CALENDAR-013 omitted options revert to their defaults` |
| 013 | brief 013 | part replacement | replace `next`, then `status`, then a `grid` table with new nodes (keeping the keys) and acknowledge | the new parts are bound; the old Button attachment is destroyed; resource counts return to the same totals; clicks on the old node do nothing | 3 | `CALENDAR-013 replaced parts rebind and the old ones are released` |
| 013 | brief 013 | nested boundary | a `<div data-ui-root>` inside the calendar containing its own `previous`, `status` and `grid` parts | the outer calendar ignores them | 3 | `CALENDAR-013 parts inside a nested root belong to the nested root` |
| 013 | brief 013 | one action, one request | listeners on the host, an ancestor and `document`; one click, one Enter | one value request and at most one focus request per action at each listener | 3 | `CALENDAR-013 one user action makes one request per channel` |
| 013 ×3 | 2.4 | duplicate parts | two `previous` (also stands for `next`), two `status` (also `error`), two `month-picker` (also `year-picker`) parts | the error is reported (consume it) and the element is unready; removing one recovers; the sibling kinds share one code path and are asserted together in the same case | 3 | `CALENDAR-013 a duplicate <previous and next\|status and error\|month-picker and year-picker> part is reported` (generated, 3) |
| 013 ×3 | 2.4 | wrong element types | a `<div>` previous, a `<div>` month picker, a `<div>` grid | `TypeError` reported; recoverable | 3 | `CALENDAR-013 a wrong element type for <previous\|month-picker\|grid> is reported` (generated, 3) |
| 013 | 2.4 | surplus descriptor grids | `visibleDuration {months: 3}` with two grid parts | the third grid is not rendered; one error reported; the rest works | 3 | `CALENDAR-013 more descriptor grids than grid parts are reported once` |
| 013 | 2.4 | foreign and missing cells | the host renders an extra cell with an unknown key, and omits one | the extra is ignored and carries no owned attributes; the missing is never focused | 3 | `CALENDAR-013 foreign cells are ignored and missing cells are never referenced` |
| 013 | 3.2 | handle misuse | disconnected root, second attachment, destroy twice, `refresh` with a bad argument | the first two throw; destroy is safe; the argument throws `TypeError` | 3 | `CALENDAR-013 direct attachment rejects misuse and destroys idempotently` |

### CALENDAR-014 controlled channels

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 014 | brief 014 | value: reject, accept, replace | F-CTL: refuse one press, accept the next synchronously, then `update({value})` externally | after each: `calendar.value`, the `selected` tokens and `aria-selected`, and root `empty` agree; zero `ui-value-change`; requests counted; the options updates emit nothing | 3 | `CALENDAR-014 a controlled value follows rejection, acceptance and external replacement` |
| 014 | brief 014 | focus: reject, accept, replace | the same for `focusedValue` and the arrow keys | the tab stop, `calendar.focusedValue` and DOM focus agree each time | 3 | `CALENDAR-014 a controlled focused date follows rejection, acceptance and external replacement` |
| 014 | brief 014 | controlled empty | `value: null` (single); `value: []` (multiple) | empty and controlled: a press requests and changes nothing until accepted | 3 | `CALENDAR-014 an empty controlled value is controlled` |
| 014 | 3.1 | mode switches | uncontrolled to controlled, controlled to uncontrolled, single to multiple, for `value` and for `focusedValue` | each `update` is rejected: the handle's `update` throws, the element's `.options` setter throws, and the last accepted snapshot stays in force | 3 | `CALENDAR-014 control and selection modes cannot change during an attachment` |
| 014 | 3.1 | epochs | the listener calls `update({value})` for an uncontrolled field with its own value | the host value wins; the request's own commit is dropped as stale; one request, no change event | 3 | `CALENDAR-014 a synchronous host update beats an obsolete commit` |
| 014 | CA-07 | submission not applicable | the calendar inside a `<form>` with two named inputs | `new FormData(form)` contains only the other inputs; the calendar adds no input, no hidden node and no entry; the child count of the form is unchanged | 3 | `CALENDAR-014 the calendar contributes nothing to form submission` |
| 014 | 4.9 | form reset | reset the form | the calendar's value and focus are unchanged | 3 | `CALENDAR-014 a form reset does not change the calendar` |
| 014 | brief 014 | update emits no user request | every kind of `update` with request listeners attached | zero `ui-value-request`, `ui-value-change`, `ui-focus-request` | 3 | `CALENDAR-014 options updates never emit user requests` |

### CALENDAR-015 lifecycle and races

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 015 | brief 015 | disconnect with a render pending | remove the element between `ui-view-change` and the host's acknowledgement; call the acknowledgement afterwards | no error, no effect; a replacement calendar with the same ids is unaffected | 3 | `CALENDAR-015 an acknowledgement after disconnect does nothing` |
| 015 | brief 015, 5.8 | timers pending | remove the element with the first-view task and a selection announcement timer pending; advance the clock | no event, the status text is unchanged by the old timer; resources released | 3 | `CALENDAR-015 pending tasks and timers die with the attachment` |
| 015 | brief 015 | reconnect | select a date and focus another; detach and re-append the same element | the uncontrolled value and focused date are kept; revisions continue after the old high-water mark; the host re-renders; an acknowledgement of the old revision is ignored | 3 | `CALENDAR-015 reconnect keeps uncontrolled state and never reuses a revision` |
| 015 | brief 015 | replace the fixture, use the old target | keep a reference to the old date button and the old handle; replace the fixture; click and press keys on it | no request, no change, no focus move; the new instance (same ids) receives nothing | 3 | `CALENDAR-015 a removed instance cannot affect its replacement` |
| 015 | brief 015 | disconnect during interaction | hold a key down and hold the mouse down on a date, then remove | no error; no stale listener; resources released | 3 | `CALENDAR-015 removing the calendar during input leaves nothing behind` |
| 015 | brief 015 | adoption | adopt the element into an inert document and back | resources released on the way out, a fresh attachment on the way back | 3 | `CALENDAR-015 adoption releases and reacquires` |
| 015 | brief 015 | destroy in a listener | `handle.destroy()` inside `ui-value-request` | the step finishes safely; no commit after destroy | 3 | `CALENDAR-015 destroying inside a request is safe` |

### CALENDAR-016 independence, nesting and ownership

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 016 | brief 016 | two instances | two `ui-calendar`s with different values, locales and foci | selection, focus, tab stops, announcements, generated ids and events are independent; keys in one do not move the other | 3 | `CALENDAR-016 two calendars do not affect each other` |
| 016 | brief 016 | composition | a calendar inside `ui-form`, beside a `ui-button`, with an ancestor listener | the form binds no field for it; the button works; events bubble to the ancestor and name the right target | 3 | `CALENDAR-016 composition with a form, a button and ancestors keeps ownership` |
| 016 | brief 016 | destroy restores owned attributes | F-DIR; before destroy the host edits a grid `aria-label` and one date's `tabindex` | owned attributes still equal to the last write return to their originals (no `role`, `tabindex="-1"`); the two host edits survive | 3 | `CALENDAR-016 destroy restores only attributes the controller still owns` |
| 016 | brief 016 | generated ids | root with `aria-labelledby`, error part without id | the generated ids are removed at destroy; a host-supplied id is never changed | 3 | `CALENDAR-016 generated ids are removed and host ids kept` |
| 016 | brief 016 | no writes outside | attach, update, refresh, destroy | attributes of the root's `aria-label`, `aria-describedby`, `aria-details`, `id`, `class` are byte-identical | 3 | `CALENDAR-016 host-owned root attributes are never written` |

### CALENDAR-017 repeatability

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 017 | brief 017 | the sequence twice | one scenario (mount, select, page, pick, announce, unmount) run twice on the page | identical observations both times; `expectReleased` between and after | 3 | `CALENDAR-017 the scenario repeats with the same result and the same baseline` |
| 017 | brief 017 | alternative order | the scenario pieces in reverse order on the same page | the same observations; the baseline each time; a failure names its piece | 3 | `CALENDAR-017 a reversed order gives the same results` |

### New requirements (101 onward)

| ID | Source | Variant | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| 101 | 2.4 | direct misuse | disconnected root; second `attachCalendar`; no grid part | the first two throw; the third throws naming the grid | 3 | `CALENDAR-101 attachCalendar rejects a disconnected, doubled or gridless root` |
| 101 | 2.4 | button already attached | `attachButton` on `previous` first | the calendar reports `Button is already attached`; unready until fixed | 3 | `CALENDAR-101 a previous button that already has a Button controller is reported` |
| 102 ×6 | 3.1 | invalid options, by group | value shape (`selectionMode: 'x'`; `value` wrong for the mode; `null` in multiple mode; `focusedValue: null`); dates (unparsable ISO; `minValue` after `maxValue`); functions (`isDateUnavailable: 1`, `createCalendar: 'x'`); duration (`{}`, `{months: 0}`, `{months: 1, weeks: 1}`, `{hours: 1}`); enums and numbers (`pageBehavior: 'x'`, `weeksInMonth: 0`, `visibleYears: 1.5`, `firstDayOfWeek: 'x'`); environment and booleans (`locale: 'not a tag'`, `timeZone: 'Nowhere/Land'`, `disabled: 'yes'`) | `TypeError` from `attachCalendar` and `update`, naming the option, before anything is touched; the element reports it at attach and throws at the setter on update, keeping the last accepted snapshot | 3 | `CALENDAR-102 invalid <value shape\|date\|function\|duration\|enum and number\|environment> options are refused` (generated, 6) |
| 102 | 3.1 | valid edge input | a `value` outside min and max; `defaultFocusedValue: null`; an ISO date-time string; an empty array in multiple mode | accepted | 3 | `CALENDAR-102 out-of-range values, null defaults and date-time strings are valid input` |
| 103 | 5.8 | range announcement | press next | the status text is `April 2026` (the range description); `role="status"`, `aria-live="polite"`, `aria-atomic="true"` | 3 | `CALENDAR-103 paging with a button announces the visible range` |
| 103 | 5.8 | not while focus is in the grids | ArrowDown across the month boundary | the status text is unchanged | 3 | `CALENDAR-103 keyboard navigation in the grids does not announce the range` |
| 103 | 5.8 | selection announcement and clear | select March 20; advance 3999 ms; advance 1 ms | the status text is `Selected Date: Friday, March 20, 2026`, still there at 3999 ms, empty at 4000 ms | 3 | `CALENDAR-103 a selection is announced and cleared after four seconds` |
| 103 | 5.8 | repeated identical message | select the same date twice via multiple toggle on then (toggle off then on) producing the same text | the repeat is cleared and rewritten in the next frame | 3 | `CALENDAR-103 an identical repeated announcement is rewritten` |
| 103 | 5.8 | no announcement at attach and for `update` of nothing | attach; `update` with the same options | the status is empty and no write happens | 3 | `CALENDAR-103 nothing is announced at attach or for an unchanged update` |
| 103 | 5.8 | multiple description | multiple, two dates | `Selected Date: …` with the two dates joined by the locale list format | 3 | `CALENDAR-103 several selected dates are announced as a list` |
| 103 | 5.8 | no status part | the fixture without one | nothing is announced; no node appears in `body` | 3 | `CALENDAR-103 without a status part nothing is announced and nothing is injected` |
| 103 | 5.8 | host changes announce | controlled value accepted by `update` | the same selection message | 3 | `CALENDAR-103 an accepted host selection is announced like a user one` |
| 104 | 6.3 | Button wiring | focus `next`, press Enter, Space, a pointer click | each pages once (reason `page`); the Button's `data-ui-state` pressed token toggles; one focus request each | 3 | `CALENDAR-104 previous and next activate through the Button controller` |
| 104 | 6.3 | disabled bounds | at the bound | native `disabled`; the Button token `disabled`; Enter does nothing | 3 | `CALENDAR-104 a disabled page button cannot page` |
| 104 | 6.3 | optional buttons | a calendar without previous and next | works; paging by keyboard | 3 | `CALENDAR-104 a calendar without page buttons works` |
| 104 | 6.3 | button destroyed with the calendar | remove the calendar | no `button` attachments or machines remain | 3 | `CALENDAR-104 the Button attachments are released with the calendar` |
| 105 | CA-14 | controlled page intent | F-CTL, pageBehavior `single`, two months, press next; the host accepts the requested date | the window moves by one month exactly as in uncontrolled mode | 3 | `CALENDAR-105 a controlled page keeps its window intent` |
| 105 | CA-14 | intent dropped | the host answers with a different date | the window follows the accepted date by the derived rule; the stale intent is not applied later | 3 | `CALENDAR-105 a stale page intent is dropped` |
| 105 | CA-14 | picker and keyboard intents | controlled; Shift+PageDown, a picker change | the window and focus agree with the uncontrolled outcome when the host accepts | 3 | `CALENDAR-105 keyboard and picker moves keep their intent when controlled` |
| 106 | 5.6 | pointer press | `pointerPress` on a date | the `mousedown` default is prevented (no `focusin` before the click); one value request and one focus request in all engines; focus ends on the pressed date | 3 | `CALENDAR-106 a pointer press selects once and focuses once in every engine` |
| 106 | 5.6 | reasons | trusted click; `element.click()`; a dispatched `PointerEvent` click of type `touch` and `pen` (labelled simulation) | reasons `pointer`, `virtual`, `touch`, `pen` | 3 | `CALENDAR-106 the request reason names the input kind` |
| 106 | 5.6 | read-only and unavailable press | `pointerPress` on an unavailable date; in read-only | focus request only, reason `pointer` | 3 | `CALENDAR-106 pressing a date that cannot be selected only moves focus` |
| 106 | CA-10, 5.6 | no pressed token, no context-menu suppression | press and hold a date; `contextmenu` on a date | no `pressed` token anywhere; the `contextmenu` event is not default-prevented | 3 | `CALENDAR-106 pressed is not projected and the context menu is left alone` |
| 107 ×5 | 5.7, P-1 | generated parts (proposed) | F-GEN | **render**: a complete grid without host code (`tr`, `th`, `td`, `button`, weekday header) and the revision acknowledged by the renderer itself, so a later host acknowledgement is ignored. **interact**: selecting, arrows and paging work with focus landing on generated cells. **reuse**: a page that keeps a week keeps the same `<tr>` node. **pickers**: `<option>`s filled and the selected one shown. **destroy**: generated nodes (and only those) removed; non-empty container content was replaced at the first render; surplus grids reported | 3 | `CALENDAR-107 generated parts <render\|interact\|reuse\|pickers\|destroy>` (generated, 5) |
| 108 | 5.4 | error wiring | an error part without `id`, `invalid` | an `id` is generated and removed at destroy; a host `id` is kept | 3 | `CALENDAR-108 the error part is wired by id` |
| 108 | 5.4 | error visibility | toggle `invalid`; selected value outside bounds; empty error text | `hidden` follows the effective flag and non-empty text | 3 | `CALENDAR-108 the error part is shown only while invalid and non-empty` |
| 109 | 5.9 | zone sources | `timeZone` option, a zoned value, neither | the descriptor's `timeZone` is the option, the value's zone, the browser's | 3 | `CALENDAR-109 the time zone comes from the option, the value or the browser` |
| 109 | 5.9 | invalid zone | `timeZone: 'Nowhere/Land'` | `TypeError` | 3 | `CALENDAR-109 an invalid time zone is refused` |
| 110 | 3.2 | readouts | the element and the handle | `value`, `focusedValue`, `view` agree with the DOM; they are null before ready; assigning throws | 3 | `CALENDAR-110 the readouts agree with the projections` |
| 110 | 3.2 | `focus()` | before and after the first render; with the cell missing | focuses the focused date's button once rendered; before the render it waits and then focuses; with focus intent dropped by focusing elsewhere it does nothing | 3 | `CALENDAR-110 focus() waits for a rendered cell and never forces a missing one` |
| 110 | 3.1 | `autoFocus` | `auto-focus` | focus lands on the focused date once after the first acknowledged render; later updates and a page do not refocus; a reconnect does | 3 | `CALENDAR-110 autoFocus focuses once after the first render` |
| 110 | 3.2 | direct callbacks | `onValueRequest` returns `false`, `undefined`, `true`; `onFocusRequest`; `onValueChange` | `false` refuses; the others commit | 3 | `CALENDAR-110 the direct callbacks follow the request protocol` |
| 111 ×3 | 5.4 | ported strings | `de-DE`, `ja-JP`, `ar-EG` | the default previous, next and picker names, "today", "selected", first and last available date and the selected-date description use that locale's source strings | 3 | `CALENDAR-111 source strings for <de-DE\|ja-JP\|ar-EG>` (generated, 3) |
| 111 | 5.4 | fallback | `locale: 'xx-YY'` and `en-GB` | the language fallback ends in `en-US` strings | 3 | `CALENDAR-111 an unknown locale falls back to English strings` |
| 112 | 3.1 | availability callback throws | `isDateUnavailable` throws for one date; consume the error | reported once for the snapshot; the date is unavailable; everything else works | 3 | `CALENDAR-112 a throwing isDateUnavailable is reported and fails closed` |
| 112 | 3.1 | `createCalendar` throws | the factory throws | attach fails reported and unready; correcting `.options` retries | 3 | `CALENDAR-112 a throwing createCalendar fails the attachment and recovers` |
| 112 | 3.3 | request callback or listener throws | direct callback throws; a DOM listener throws | the step completes; state consistent; the next action works | 3 | `CALENDAR-112 a throwing request listener does not corrupt state` |
| 113 | brief 017, shared 11 | seeded model-generated sequence | a seeded random walk of 60 steps over arrows, Page keys, Home, End, press, Enter, next, previous, a picker change, `update` of availability, a locale switch, and a refused request; seed in the title | after every step: at most one tab stop and it is rendered and enabled; DOM focus inside the grids is on the focused date's button; `aria-selected` count equals the selected set; no duplicate keys; a request count equals the number of eligible actions | 3 | `CALENDAR-113 a seeded random sequence keeps the invariants (seed 20260311)` |

### Counts

The matrix has **255 named cases**, each with a unique title that starts with its requirement ID: CALENDAR-001 (16), 002 (28), 003 (10), 004 (13), 005 (15), 006 (15), 007 (6), 008 (12), 009 (19), 010 (21), 011 (7), 012 (9), 013 (13), 014 (8), 015 (7), 016 (5), 017 (2), 101 (2), 102 (7), 103 (8), 104 (4), 105 (3), 106 (4), 107 (5, conditional on P-1), 108 (2), 109 (2), 110 (4), 111 (4), 112 (3), 113 (1). Generated families are counted per generated case. Every row runs in all three engines. Rows that depend on a decision: 107 (CA-03 and P-1). If the orchestrator wants a smaller first release the lowest-value rows are the three duplicate-part and three wrong-type generated cases in 013, four of the seven `firstDayOfWeek` cases in 006 (Sunday, Monday and Saturday still cover the week-start variants), and the 102 group cases that repeat one validation path.

Rows that are simulations or partial evidence, labelled in their titles or setups: the touch and pen reasons in 106 (a dispatched `PointerEvent` click is protocol evidence only, not touch input); the real `contextmenu` is a synthetic event; no row claims screen-reader, physical touch, appearance or virtual-keyboard evidence (11.3, E-1 to E-5).

New requirement IDs and their rationale: 101 direct-attachment misuse and Button conflict; 102 option validation; 103 announcements; 104 previous and next through Button; 105 the controlled page intent; 106 pointer press details and reasons; 107 the generated renderer (proposal); 108 error wiring; 109 time zone sources; 110 element and handle surface (`readouts`, `focus()`, `autoFocus`, direct callbacks); 111 ported strings; 112 host callback failures; 113 a seeded model-generated sequence.

## 10. Assignment boundary

- Allowed paths (assignment): `packages/design-system/src/behaviours/calendar/`, `packages/design-system/src/elements/calendar.ts`, `packages/design-system/tests/browser/calendar.spec.js`, `packages/design-system/docs/components/calendar.md`, this contract, `packages/design-system/docs/implementation/reports/calendar.json`.
- Files planned: `src/behaviours/calendar/index.ts` (`attachCalendar`, `CalendarHandle`, option normalisation and validation, the public types), `model.ts` (pure, DOM-free: `alignStart/Center/End`, `constrainStart/Value`, `previousAvailableDate`, navigation targets, selection toggling and `normalizeValue`, week and grid computation, `buildView`, ported from the pinned source with attribution), `machine.ts` (the `calendar` and `view` machines, 6.1 and 6.2), `dom.ts` (part discovery and validation, delegated listeners, scan, projection writes, focus application), `strings.ts` (source strings for 34 locales, Apache-2.0, attributed), `renderer.ts` (generated parts, P-1), `types.ts`; `src/elements/calendar.ts` (the `ui-calendar` adapter).
- Element adapter details: `family = 'calendar'`; `partsComplete()` is "at least one owned `grid` part"; `structure()` returns `[]`; `static attributeOptions` as in 3.1; `static observedSubtreeAttributes = ['lang', 'dir']`; `eventOptions()` returns `onValueRequest`, `onFocusRequest` (both `(request) => emit(this, name, request)`, returning its boolean so `preventDefault()` refuses), `onValueChange` and `onViewChange` (`void emit(...)`); `preserve(handle, options)` returns `{defaultValue, defaultFocusedValue}` for the channels that are uncontrolled; the class also defines `focus()`, `view`, `value` and `focusedValue`; the module exports the class and registers `ui-calendar` with `register`.
- The element module imports `attachCalendar` only; it imports no React, Redux or CSS and registers nothing but `ui-calendar`. The behaviour module imports `behaviours/button` (`attachButton`) through its public entry, `internal/announce`, `internal/modality`, `internal/navigation` (`directionOf`), `internal/locale` (`localeOf`), `internal/date`, `internal/controller`, `internal/collection` (`scanCollection`), `internal/state`, `internal/events`, `internal/machine`, `internal/scope`. It has no top-level `window`, `document` or `HTMLElement`.
- Test file: `packages/design-system/tests/browser/calendar.spec.js`. Port **43203**. Entry `/build/elements/calendar.js`; tags `['ui-calendar']`; `styleOwnership: []`; `controlledClock: true`; `contextOptions: {locale: 'en-US', timezoneId: 'America/New_York'}`; `verifyReleased: expectReleased`.
- Commands (from `packages/design-system`, per conventions section 10): `npm run build:browser`; `KEEL_TEST_PORT=43203 KEEL_TEST_OUTPUT=test-results/calendar npx playwright test -c playwright.config.js tests/browser/calendar.spec.js --workers=1 --project=chromium`; the same without `--project` (all three engines, one worker); `npx tsc -p tsconfig.json --noEmit`; `npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/calendar src/elements/calendar.ts tests/browser/calendar.spec.js`.
- Browser projects: chromium, firefox, webkit.
- Documentation output: `docs/components/calendar.md` (the three ways to use it, the render protocol with the plain-JavaScript example, options, events, keyboard map, focus model, announcements, locale and calendar systems, generated parts, differences from React Aria, and the reuse promise for dependants).
- Shared files reused unchanged: `machine.ts`, `scope.ts`, `controller.ts` (`lifetime`, `part`, `optionalPart`, `owned`, `generateId`, `setText`), `collection.ts` (`scanCollection`), `events.ts` (`emit`), `state.ts`, `announce.ts`, `modality.ts`, `navigation.ts` (`directionOf`), `locale.ts` (`localeOf`), `date.ts`, `behaviours/button`, `elements/base.ts`. No shared file edit and no `package.json` edit is requested; the orchestrator adds `./behaviours/calendar` and `./elements/calendar` at integration.
- Blocked dependencies: none. Defaults if the orchestrator does not answer: CA-01 to CA-14 as recommended; P-1 off (section 5.7 is then not implemented and CALENDAR-107 is dropped).

## 11. Differences, proposals and issues

### 11.1 Source differences

| ID | Difference | Reason | Affected |
| --- | --- | --- | --- |
| SD-1 | `onChange` and `onFocusChange` become the cancelable request protocol (`ui-value-request`, `ui-focus-request`) plus, for uncontrolled selection only, `ui-value-change`; no accepted-focus notice | shared rules section 7; a controlled host accepts by assigning the next snapshot | 001, 003, 014 |
| SD-2 | Constraining the focused date (options change, `focusedValue` outside min and max) raises no request; the source calls `onFocusChange` | an options update is not a user action (shared rules 7) | 004, 011 |
| SD-3 | `validationState` and `errorMessage` are not adopted | deprecated alias; RAC omits `errorMessage`; the `error` part replaces it | 004 |
| SD-4 | `CalendarState.value` is always in the display calendar; `handle.value` returns each value in its own calendar | the source emits values in the original calendar (`normalizeValue`); readouts match what a host would store | 001, 009 |
| SD-5 | `CalendarGrid.offset`, `CalendarHeading.offset` (free `DateDuration`) become the part's document-order index; `weekdayStyle` is a calendar option instead of a per-grid prop | the descriptor is computed once for the calendar; hosts render one grid per month | 005, 006, 008 |
| SD-6 | The interactive date is a native `<button>` inside a `<td>`; the source uses `<div role="button">` inside `<td role="gridcell">`. The gridcell role is the `<td>`'s implicit role inside `role="grid"` | native-first; keeps keyboard activation and focus native | 001, 002, 012 |
| SD-7 | No `pressed`, `hovered` or `focus-visible` projection (`isPressed`, `isHovered`, `isFocusVisible`) | native `:active`, `:hover`, `:focus-visible` express them exactly | 106 |
| SD-8 | `selectionMode` is fixed per attachment | converting values between modes during an update has no defined source behaviour | 014 |
| SD-9 | No `value` and no `focused-value` attribute; `default-value` is single-mode only | an attribute would silently make the element controlled; structured values are options only | 012 |
| SD-10 | The root's `aria-label` is not rewritten with the visible range; the grid carries it; the root `role="application"` is written only when the host set no role | the root label is host-owned; the grid label is where the source also puts the range | 012 |
| SD-11 | The context menu is not suppressed on touch long-press | untestable without touch hardware and hostile to right-click; documented evidence gap | 106 |
| SD-12 | A held Enter on a date activates once; the source repeats (`allowRepeats`) | consistent with the Button decision D-006 and with multiple-mode toggling | 002 |
| SD-13 | No `setValue(null)` or `selectDate` command; a controlled host updates its snapshot | the family's value channel is request and acceptance | 001, 014 |
| SD-14 | A throwing `isDateUnavailable` is reported once per snapshot and the date is unavailable | fail closed rather than selecting a date that could not be checked | 004, 112 |
| SD-15 | Stricter validation: `focusedValue: null`, `null` in multiple mode and `minValue` after `maxValue` are `TypeError`; the source treats a null `focusedValue` as uncontrolled | `undefined` alone selects uncontrolled mode (shared rules 7) | 102 |
| SD-16 | `visibleDuration` takes exactly one unit; months and years derive one grid per month | the alignment code in the source treats the largest unit only | 005, 102 |
| SD-17 | The visually hidden `<h2>` and trailing next button are host markup | the controller creates no nodes | 012 |
| SD-18 | Announcements need a host `status` part; the source injects a global live region | decision D-005 | 103 |
| SD-19 | The window never moves ahead of an accepted focus change; the source moves it immediately when paging, then snaps it back if focus is refused | window and focus are one decision; the page start is carried as intent (CA-14) | 105 |
| SD-20 | `firstDayOfWeek` is passed to every week computation, including `alignStart` and `focusSectionStart` for week durations where the source omits it (P-5) | the source's omission is a defect: alignment would disagree with the rows | 006, 002 |
| SD-21 | `CalendarCell`'s `onHoverStart/End/Change` and every React handler prop have no counterpart; the `date` button is a native element, listen with `addEventListener` | no React API | n/a |

All of SD-1 to SD-21 are orchestrator-classifiable compatibility differences; none is user-approved.

### 11.2 Proposals (not approved until the orchestrator decides)

| ID | Proposal | Why | Cases |
| --- | --- | --- | --- |
| P-1 | Opt-in generated-parts renderer (CA-03) | HTML-only consumers | 107 |
| P-2 | `data-ui-outside` covers outside-visible-range (CA-05) | no registry change | 005, 006 |
| P-3 | Default accessible names for previous, next and the pickers (CA-09) | source localises them; the host does not have to | 008, 012 |
| P-4 | Native `disabled` on disabled dates, `aria-disabled` on unavailable ones, item tokens on the `<td>` (CA-08) | source semantics with native elements | 004 |
| P-5 | Pass `firstDayOfWeek` everywhere (SD-20) | consistency | 002, 006 |
| P-6 | `aria-current="date"` on today's button in addition to the "Today, …" label | the `current` token must have its semantic counterpart (shared rules 10) | 007 |
| P-7 | Element `focus()`, `view`, `value`, `focusedValue` | the source's `ref` capability to direct focus, and a pull for the descriptor | 110 |
| P-8 | Revisions never repeat for one root; first descriptor is deferred a task (CA-02, CA-11) | acknowledgement safety | 010, 015 |
| P-9 | `locale` and `timeZone` options and attributes (CA-13) | K19, K20 | 009, 109 |

### 11.3 Recorded smaller points and evidence gaps

- D-1: multiple-mode values keep insertion order, as the source; they are not sorted into collection order (decision D-046 is for collection families).
- D-2: `ui-value-change` is for uncontrolled commits only, so a controlled host that wants every change listens to its own accepted state.
- D-3: no midnight timer; today is evaluated at attach, update and refresh.
- D-4: the grid label for a `{days}` or `{weeks}` duration uses the range formatter, which differs by locale; the cases assert the pieces (start date, end date, the joining word from the strings) rather than a full English sentence.
- D-5: the picker name uses `Intl.DisplayNames` (`dateTimeField`). If an engine lacks it the labels fall back to the strings `month` and `year`; the case asserts a non-empty name.
- D-6: a held Home or End moves once; arrows and Page keys repeat.
- E-1 (evidence gap): no real touch, long-press, virtual keyboard or screen-reader evidence; touch and pen reasons are simulated `PointerEvent` clicks.
- E-2 (evidence gap): appearance, focus rings and hit-target size are not tested (unstyled boundary).
- E-3 (evidence gap): the 34 shipped locales' strings are ported verbatim; three are asserted in the browser plus the English fallback. A type check that every locale has all twelve keys is part of the implementation but is not a browser case.
- E-4 (evidence gap): `locale`/calendar coverage is representative (Gregorian, Hebrew, Japanese, Buddhist, Islamic Umm al-Qura), not exhaustive; leap and era boundaries are sampled.
- E-5 (evidence gap): bfcache and session-history restoration are not exercised.

### 11.4 Contract issues for the orchestrator

None blocks implementation and none asks for a shared-file edit. They are visible so the same trap is not hit twice.

- **CI-1. `UiElement.refresh()` drops a call made before the handle is assigned.** `UiElement.refresh` reads `this.#handle`, which `attachController` has not returned yet while the controller runs inside it. A host that acknowledges inside a synchronous first event would lose the acknowledgement. This family avoids it by deferring its first event (CA-02). A base fix (queue the argument until `ATTACHED`) would let a later family emit synchronously.
- **CI-2. A structure change reattaches without calling `preserve()`.** The base `reattach` effect destroys and re-attaches with the explicit snapshot, so an uncontrolled value would reset. This family returns `[]` from `structure()` and rebinds optional parts in place. Families with real structural parts and uncontrolled state will hit it.
- **CI-3. Package exports.** The orchestrator adds `./behaviours/calendar` and `./elements/calendar`. If `range-calendar` and the date pickers are to import `model.ts` and `strings.ts` they need either an `exports` subpath or promotion to `internal/` (CA-04).
- **CI-4. The base observes `disabled`, `id`, `data-ui-part`, `data-ui-key` on the subtree**, including attributes this controller writes. Writes made inside an element effect are discarded by `takeRecords`; writes made in an event listener (a key press moves the tab stop) cause one extra idempotent refresh. No loop, a small cost. A per-family exclusion list in the base would remove it.
- **CI-5. `createAnnouncer` has no timed clear.** The 4000 ms clear of the selection message is a family-owned counted timer. If another family needs the same, the announcer could take an optional `clearAfter`.
- **CI-6. Registered reasons.** `ui-focus-request` and `ui-value-request` have family-defined `reason` unions (3.1). The registry only names the events; no registry change is needed, but the orchestrator may want a shared `OPEN_REASONS`-style export for `range-calendar` and the date pickers so the vocabularies agree.

### 11.5 Approval

Set `contract-ready` only after the orchestrator has resolved CA-01 to CA-14, decided P-1 to P-9, classified SD-1 to SD-21 and hashed the final text. Until then no implementation or test code exists for this family.

## 12. Reusable surface for dependants (`range-calendar`, date pickers)

Promised stable once frozen; exported from `behaviours/calendar` (or promoted under CA-04):

- **View protocol.** `CalendarView`, `CalendarGridView`, `CalendarCellView`, `CalendarPickerView`, `ViewChange`, `ViewReason`, the `ui-view-change` event and `refresh({viewRevision})` acknowledgement rules (2.3), the per-root revision high-water mark. A range calendar reuses the descriptor and adds selection-endpoint metadata (`selectionStart`, `selectionEnd`, `range` on cells) as its own structural-signature-neutral state flags, projected through the same single-writer rule (CA-01) and `data-ui-range` (already in the registry).
- **Focus model.** The roving tab stop, the intent-based focus application gated by acknowledgement, the recovery rule and the focus request protocol (5.3), including the previous and next button hand-off.
- **Pure model.** `alignStart/alignCenter/alignEnd/constrainStart/constrainValue/previousAvailableDate`, the navigation target functions, `normalizeValue`, week and grid computation and `buildView`, with the `firstDayOfWeek` fix.
- **Strings and formatting.** The ported strings with their language fallback and the range, selected-date and cell label builders.
- **Part vocabulary.** `previous`, `next`, `heading`, `grid`, `grid-header`, `grid-body`, `header-cell`, `cell`, `date`, `month-picker`, `year-picker`, `status`, `error`.
- **What a dependant must not do.** Write cell attributes from the host side, attach a second `calendar` behaviour to the same root, or focus a cell that is not in an acknowledged render. A date picker composes the calendar inside its popover through `attachCalendar` and observes `ui-value-request` / `ui-value-change` and `ui-focus-request`; its own open and close requests stay on the popover contract.

## 13. Status

Draft for review. `contract-ready` is not set. After the orchestrator resolves the items in section 0 and the proposals in 11.2, I will implement against the frozen text and produce the spec, the documentation and the report.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 0e957bc. These amendments override anything above that conflicts with them.

- **A-1.** CA-01 (structure-only revisions; the controller projects selection, focus, availability, today and paging state) and CA-02 (first `ui-view-change` one task after attach, descriptor also pullable) are approved.
- **A-2 (CI-1).** Fixed centrally (decision D-054, FOUNDATION-045): a `refresh()` made while the element is attaching is replayed once the handle exists. Keep the CA-02 deferral anyway, for listeners added after connection.
- **A-3 (CA-03, P-1).** The opt-in generated-parts renderer (`renderer.ts`, `generateParts` / `generate-parts`, default off) is approved as a separately documented renderer with the ownership in section 5.7. It must create and remove only the nodes it documents, and the controller must work identically with host-rendered parts.
- **A-4.** CA-04 (model and strings exported from `behaviours/calendar` for range-calendar and the pickers; not promoted to `internal/`), CA-05 to CA-14 are approved as written.
- **A-5.** P-2 to P-9 are accepted as orchestrator-classified decisions; SD-1 to SD-21 are recorded compatibility differences, not user-approved deviations. Keep the full 255-case matrix (ignore the section 9 trim guidance).
- **A-6.** Verify the section 5.10 engine assumptions first; if one fails, return a contract issue before implementing the affected rows. Use `pointerPress`/`pointerPressAt` (D-047).
- **A-7.** Before implementing: delete your untracked draft of this contract, merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Recorded by the orchestrator on 2026-11-30 under contract change control, from the implementation report.

- **R2-1 (CAL-IMPL-1, CALENDAR-004).** Source parity, checked against the pinned `useCalendarCell.ts` (an invalid cell that is not disabled has `isSelected = true`): a selected date that becomes unavailable stays selected and is shown invalid; the committed value is unchanged. The orchestrator changed `model.ts` and the CALENDAR-004 case at integration (decision D-059).
- **R2-2.** CAL-IMPL-2 to CAL-IMPL-5 and the listed implementation differences (click reason from a keydown flag, `generateParts` fixed per attachment, the counted document `focusin` listener, the two one-task deferrals, heading era honouring `format.era`) are accepted as reported.

## Orchestrator extension (revision 3)

Recorded by the orchestrator on 2026-11-30 under contract change control, for RangeCalendar (its contract issue RC-01).

- **R3-1.** An additive, default-off overlay surface is added to `behaviours/calendar` exactly as specified in section 12.1 of `contracts/range-calendar.md`: `CalendarOptions.externalSelection` and `CalendarOptions.overlay` (`CalendarOverlay`: `highlight`, `committed`, `anchor`, `invalid`, `invalidRange`, `min`, `max`, `isDateUnavailable`, `prompt`), `handle.setOverlay(overlay | null)` (no epoch bump, no request), `handle.moveFocus(iso, reason, originalEvent?)` (ordinary request protocol), `onFocusChange({value, iso, reason, visibleStart})`, `CalendarView.selection`, `CalendarCellView.range` and `CalendarCellView.prompt`, `projectCells` writing `data-ui-range` and `aria-description` only when an overlay supplies them, and the overlay's bounds and availability applied wherever the calendar reads min, max and availability.
- **R3-2.** With no overlay, behaviour is unchanged: all existing CALENDAR cases must pass unmodified. New cases CALENDAR-114 to CALENDAR-119 protect the extension for dependants. The change is implemented by the range-calendar worker under this revision (single writer; the calendar worker has finished).
