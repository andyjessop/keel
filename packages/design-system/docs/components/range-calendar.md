# Range calendar

A range calendar is a calendar (see [calendar.md](./calendar.md)) in which the user chooses one **range** of dates: a start and an end, both inclusive. It is a light-DOM component, `<ui-range-calendar>`, built on the same native `<table>`, `<button>` and `<select>` parts and the same host-rendering protocol as the calendar. Everything shared (the parts, the view descriptor and how to render and acknowledge it, focus, paging, pickers, names, announcements, locale and calendar systems) works exactly as it does there; this page only describes what a range adds.

The contract this page summarises is `packages/design-system/docs/implementation/contracts/range-calendar.md` (revision 1).

## How it is built

`attachRangeCalendar(root, options)` attaches the calendar's own controller to the root and gives it the selection to paint (the calendar's *overlay*, described at the end of calendar.md). On top it adds two small state machines: the **range** owner (the accepted range, the anchor and the selection session) and the **pointer** owner (one press, touch delay and drag). The calendar never learns what a range is; the range owner never writes a cell attribute.

## Three ways to use it

The markup is the calendar's, with the tag changed. Render the descriptor with the same function and acknowledge it with `refresh({viewRevision})`:

```html
<ui-range-calendar aria-label="Trip dates">
  <button type="button" data-ui-part="previous">Previous</button>
  <h2 data-ui-part="heading"></h2>
  <button type="button" data-ui-part="next">Next</button>
  <table data-ui-part="grid">
    <thead data-ui-part="grid-header"></thead>
    <tbody data-ui-part="grid-body"></tbody>
  </table>
  <p data-ui-part="error" hidden>Choose an available range.</p>
  <div data-ui-part="status"></div>
</ui-range-calendar>
```

```js
import '@keel/design-system/elements/range-calendar';

const range = document.querySelector('ui-range-calendar');
range.addEventListener('ui-view-change', (event) => {
  render(range, event.detail.view);                        // your renderer, or add the generate-parts attribute
  range.refresh({ viewRevision: event.detail.revision });
});
range.options = { defaultValue: { start: '2026-03-10', end: '2026-03-14' } };
```

Direct attachment without the element:

```js
import { attachRangeCalendar } from '@keel/design-system/behaviours/range-calendar';

const handle = attachRangeCalendar(root, {
  commitBehavior: 'reset',
  isDateUnavailable: (date, anchorDate) => anchorDate !== null && date.compare(anchorDate) < 0,
  onValueRequest({ value, iso, reason }) { return confirm(iso); },   // false refuses an uncontrolled commit
  onViewChange({ view, revision }) { render(root, view); handle.refresh({ viewRevision: revision }); },
});
```

## The selection session

The user chooses a range in two steps, and the steps are kept apart so that a refused or abandoned selection can never become the value:

- **Accepted range.** `{start, end}` or `null`. This is the only thing that is ever requested, committed or emitted.
- **Anchor.** The first date chosen. While it exists, the calendar is *choosing the end*: the highlighted range runs from the anchor to the accepted focused date, so moving focus, with the keyboard or the pointer, moves the preview.
- **Highlight.** What is painted as selected: the preview while choosing, otherwise the accepted range.

A session starts by pressing or activating a date (the anchor), and ends when the range is completed, cancelled or replaced. Completing it ends it first and then raises one `ui-value-request`; a refused, ignored or late-accepted controlled request therefore leaves the old range on screen and no preview.

| Input | What happens |
| --- | --- |
| Mouse or pen press on a date | starts the session at once (anchor); pressing and releasing the same date leaves the session open; releasing on another date completes it |
| Touch | a press held for 200 ms starts a drag; a quick tap starts on release; a second tap completes |
| Enter or Space | no session: start, and move focus to the next day (else the previous) so the preview shows a range; session: complete with the focused date |
| Press an end of an existing valid range | drags that end: the anchor becomes the other end; releasing on the same date restarts from it |
| Escape | cancels the session (no request); the event is not stopped, so a surrounding popup also receives it |
| `update` with another range, `disabled` or `readOnly` | ends the session (no request) |

Reverse selections are ordered; two activations of the same date give a one-day range.

## Options

Everything of the calendar except `selectionMode`, plus:

| Option | Meaning |
| --- | --- |
| `value`, `defaultValue` | `{start, end}` of date values or ISO strings, or `null`. Controlled when `value !== undefined`. Options only: a range is structured, so there is no attribute |
| `commitBehavior` | `select` (default), `clear` or `reset`: what happens when focus leaves or a pointer is released outside the calendar body in the middle of a selection. `select` completes the range from the anchor to the focused date, `clear` requests `null`, `reset` abandons the selection. The page buttons, the pickers and the date buttons never trigger it |
| `allowsNonContiguousRanges` | with `isDateUnavailable`, whether a range may contain unavailable dates. When false, while an anchor exists the cells beyond the first unavailable date either side are disabled |
| `isDateUnavailable(date, anchorDate)` | `anchorDate` is the current anchor, or `null` while resting; availability is recomputed whenever it changes |

Attributes: `commit-behavior`, `allows-non-contiguous-ranges` and the calendar's scalar attributes (not `value`, `default-value` or `selection-mode`).

## Events

| Event | Detail | When |
| --- | --- | --- |
| `ui-value-request` (cancelable) | `{value, iso, reason, originalEvent?}`; `iso` is `{start, end}` or `null`; reasons `pointer`, `touch`, `pen`, `keyboard`, `virtual`, `outside-release`, `blur` | one per completed range or policy; none when a selection starts or is reset |
| `ui-value-change` | the same, without `originalEvent` | after an uncontrolled commit that changed the range |
| `ui-focus-request` (cancelable) | the calendar's | arrow keys, paging, pickers, a pressed date, the keyboard advance, and the pointer entering a selectable date while an anchor exists (so the preview is a focus request the host may refuse) |
| `ui-view-change` | the calendar's, with `view.selection` | structural change only; a selection never issues a revision |

The order for completing a range is `ui-value-request`, `ui-value-change` (uncontrolled), then a `ui-focus-request` for the pressed date if it is not already the focused date. A host `update` made inside a listener wins over the request in flight.

## Projections

- Cells: the calendar's tokens (`selected`, `current`, `disabled`, `invalid`), `aria-selected`, plus `data-ui-range="start|middle|end|single"` on selected cells inside the highlight (an adjacent-month duplicate or an unavailable interior date carries none).
- The focused selectable date carries `aria-description` with the localised "click to start/finish selecting a date range" prompt.
- Endpoint buttons of the accepted range are labelled with the selected range description; the status part announces it for four seconds.
- The descriptor gains `selection: {anchor, highlight, committed}`; handle and element readouts: `value`, `focusedValue`, `anchorValue`, `highlightedRange`.

## Differences from React Aria

Recorded in contract section 11.1 (SD-R1 to SD-R13): requests instead of `onChange`; a refused controlled request ends the session; `data-ui-range` only on selected cells; the context menu is blocked only during a touch or pen gesture; sessions never stay stranded (a policy with nothing to propose, `disabled`, `readOnly`); prompts as `aria-description`; pen behaves like mouse; the blur policy is confirmed a task later.

Implementation notes and evidence gaps (touch, pen and `pointercancel` are only simulated; no screen-reader evidence) are in the worker report.
