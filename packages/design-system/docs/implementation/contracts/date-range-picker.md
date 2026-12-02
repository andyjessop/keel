# Date range picker family contract

Status: **implemented, not frozen.** Written and implemented by the `date-range-picker` worker (attempt `date-range-picker-1`, branch `comp/date-range-picker`, base `698c2d9`). The orchestrator reviews, decides section 8.4, hashes and freezes it. Nothing here claims the family is verified: section 7 states what the browser suite exercised, and section 8.2 lists what it did not.

Source: react-spectrum at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Files cited: `DatePicker.tsx` (RAC, lines 273-382 for the range component), `useDateRangePickerState.ts` (react-stately, 396 lines), `useDateRangePicker.ts` (react-aria, 288 lines), `utils.ts` (react-stately datepicker, 109-237 and 285-314), `intl/datepicker/en-US.json`, and `packages/react-stately/intl/datepicker/*.json` (`rangeReversed`). All were fetched read-only from the pinned commit. Line numbers refer to those files.

## 1. Identity and authority

- **Tag and part.** `ui-date-range-picker`. Owned part: `DateRangePicker` (the root, which is also the popover root).
- **Closest integrated family.** `date-picker`. This family mirrors its composition (two field instances, a popover, a calendar attached while open, two owners O and V, controlled `open` through `ui-open-request`, the 34 localised strings and real pointer input) and its contract decisions D-12, D-17, D-19, SD-10, SD-13 and SD-15, as the orchestrator accepted them.
- **Dependencies, used through their public exports only.** `attachDateField` (each endpoint's segments and form value), `attachPopover` (visibility, placement, dismissal, focus restoration), `attachRangeCalendar` (the range grid, attached while the popup is open), `tabbables` (group arrow keys), and `projectTokens`, `generateId`, `lifetime`, `part`, `optionalPart`, `createOwner` and `defineMachine` from the shared runtime.
- **`modal` is not composed.** The source composes `Popover` and `Dialog` without a `ModalOverlay` (`DatePicker.tsx` 224-235, the same shape as the date picker). Modal behaviour comes from `attachPopover` with `nonModal: false`. This follows the date-picker's SD-10 decision, which the orchestrator accepted. The brief's dependency list still names `modal`; the orchestrator should confirm that this is intended for the range picker too.
- **Level.** 4, a composite. Two flat owners (section 5). No new event name, state token, extension or shared service. The picker reuses `ui-value-request`, `ui-value-change`, `ui-open-request`, `ui-open-change` and `ui-view-change`. One additive option is proposed (D-R4, section 8.4).

## 2. Anatomy

The brief's anatomy is adjusted in two places, both forced by the children's own rules.

```html
<form>
<ui-date-range-picker id="r" lang="en-US" generate-parts>
  <span id="r-label" data-ui-part="label">Travel dates</span>
  <div data-ui-part="group">
    <div data-ui-part="start-field">
      <div data-ui-part="input"></div>                <!-- start segments (host or generated) -->
      <input type="hidden" data-ui-part="value" name="start">
    </div>
    <div data-ui-part="end-field">
      <div data-ui-part="input"></div>
      <input type="hidden" data-ui-part="value" name="end">
    </div>
    <button type="button" id="r-trigger" data-ui-part="trigger">Choose</button>
  </div>
  <span id="r-desc" data-ui-part="description"></span>      <!-- optional -->
  <div id="r-popup" data-ui-part="popup" popover="auto">
    <div id="r-dialog" role="dialog" data-ui-part="dialog">
      <ui-range-calendar data-ui-part="calendar">           <!-- attached while open -->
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

**Deliberate differences from the brief's anatomy.** (a) The brief's `start-input` and `end-input` are the field segment containers. The date field's root must hold exactly one `value` carrier and one `input` container (`date-field/index.ts` `discover`), so each endpoint's root is a `start-field` or `end-field` part that holds both (the date picker's `field` wrap, its deliberate difference (a)). (b) The calendar part is a `ui-range-calendar` element tag, as the brief shows. The range calendar treats its root as an instance only when the root is `ui-range-calendar` or carries `data-ui-root` without `data-ui-part` (`range-calendar/index.ts` line 63, `INSTANCE`); a plain `div` root silently rejects every date press. This bundle does not register `ui-range-calendar`, so the tag stays inert; a page that loads the range-calendar element as well must not put it inside a picker. (c) The brief's `aria-labelledby` on the endpoint containers is replaced by an `aria-label` on each field root (section 3, D-R9). (d) The picker has no hidden carrier of its own: each endpoint's carrier is its date field's `value`, so each value is submitted once (shared rule 9).

Plain JavaScript: `import { attachDateRangePicker } from '<pkg>/behaviours/date-range-picker'`, then `attachDateRangePicker(root, options)` returns `{update, refresh, destroy, show, hide, focus, value, open}`. The element `<ui-date-range-picker>` wraps the same function. The module has no top-level reference to `window`, `document` or `HTMLElement`.

## 3. Decisions

- **D-R1 Value ownership (`useDateRangePickerState.ts` 113-128, 149-154).** The accepted value is a complete range or null, owned by the picker's V owner. A controlled picker (`value` defined at attachment) takes it from the host. An uncontrolled picker commits to `defaultValue`. The two fields and the calendar receive it as input and own nothing.
- **D-R2 The endpoint drafts (`useDateRangePickerState.ts` 118-126, 130-139).** While no complete range is accepted, the fields show the endpoints last committed by the user (the source's `placeholderValue`). A complete range displays itself. A partial candidate never becomes a value: when only one end is set, the accepted value stays null, as the source's `setValue` sends `null` only for an incomplete range it already held.
- **D-R3 Endpoint requests (`useDateRangePickerState.ts` 264-284; `date-field` 9.4 as implemented).** A field's committable value is the candidate endpoint, combined with the other endpoint as it stands. A complete candidate is proposed as a range with the field's reason (`input`, `increment`, `decrement`, `page`, `home`, `end`, `clear`, `blur` or `reset`). An incomplete candidate is proposed as `null` only when it clears an accepted range (`clear`); otherwise it is kept as a draft with no request. A refused proposal leaves the accepted value, the drafts and the field buffer unchanged. The date field requests each committable keystroke, so typing a four-digit year makes four requests (one per digit), and the last carries the final value. This is the date field's behaviour, not a picker choice.
- **D-R4 `calendarCommitBehavior` (a proposal, see section 8.4).** The range calendar's `commitBehavior` (`clear`, `reset` or `select`) is a child option. The source's DateRangePicker never sets it (`calendarProps` in `useDateRangePicker.ts` 265-283 carries no such field), so the source always runs the child's default. The brief requires each child policy to be exercisable through the picker, so the picker forwards `calendarCommitBehavior` unchanged to the child and never overrides it. Default: the child's `select`.
- **D-R5 Calendar choice (`useDateRangePickerState.ts` 173-196).** The calendar's completed range is handled in one of three ways. Without time, it is proposed at once, with reason `pointer`, `touch`, `pen`, `keyboard` or `virtual`, or the calendar's `outside-release` or `blur`. With a time granularity, it commits with times when the popup closes or when the accepted range already has times (`'hour' in value.start`, source line 151); otherwise it waits as a calendar draft (`picking`) with no request. A `null` from the calendar is a clear, proposed as `null` (SD-R7). The popup closes only when `shouldCloseOnSelect` is true, read once per selection (D-R6).
- **D-R6 `shouldCloseOnSelect` (`useDateRangePickerState.ts` 144, 174-175, 193-195).** Boolean or callback, default `true`. The callback is read once, at the moment a calendar range completes (the same point as the source, line 174).
- **D-R7 Close commits a calendar draft (`useDateRangePickerState.ts` 289-299).** When the popup closes with a calendar draft and no accepted range, the draft commits with the placeholder times (midnight, or the placeholder's own time, `utils.ts` 231-237). The commit has reason `close`. A close with an accepted range commits nothing. Closing with the calendar's own anchor set (a selection begun but not completed) raises no request, because the range calendar ends its session on destroy (range-calendar 3.2).
- **D-R8 Times (`useDateRangePickerState.ts` 179-182, 198-200, 292-297).** A commit uses the accepted range's own start and end times when it has them, else the placeholder time for each end. `setTime` and `setTimeRange` are not ported, because `DatePicker.tsx` never calls them (SD-R10).
- **D-R9 Endpoint names (`useDateRangePicker.ts` 109-117).** Each field root is written `role="group"` (only when it has no role) and `aria-label` set to the locale's "Start Date" or "End Date" (`en-US.json`). The source writes the same names on the field group props; Keel writes them on the picker-owned field root (SD-R9).
- **D-R10 Validation (`utils.ts` 133-147; `useDateRangePickerState.ts` 241-253).** A reversed range (end before start) is accepted as given and is invalid. Its message is the source's `rangeReversed` for the locale (stately intl, 34 locales, ported to `strings.ts`). The picker writes the reversed message and the host's `validate` result through the `validate` option of both date fields, so both endpoints report `invalid`. `minValue`, `maxValue` and `isDateUnavailable` (with anchor `null`, source line 235) go to each field, which reports its own range messages through its own validation (SD-R5).
- **D-R11 Description (`useDateRangePicker.ts` 100-106; `useDateRangePickerState.ts` 303-385).** When a complete range is accepted, `Selected Range: {startDate} to {endDate}` (localised, `strings.ts` via the date picker's table) is written into the optional `description` part. The two dates come from `formatValue`: when both ends share a zone and granularity and differ, the source's `formatRangeToParts` output is split at the last shared literal before the end part (lines 339-362). `en-US` `March 14 – 20, 2026` therefore becomes start `March 14` and end `20, 2026`. Otherwise each end is formatted alone. The era and leading-zero options are not forwarded (SD-R6).
- **D-R12 Group and trigger (`useDateRangePicker.ts` 122-149, 203-223; `useDatePickerGroup.ts` 22-130).** The group has `role="group"`, `aria-labelledby` (label), `aria-describedby` (description when it has text) and `aria-disabled="true"` when disabled. Its keyboard handling is suppressed while open (`useDateRangePicker.ts` 188-202). `Alt+ArrowDown` and `Alt+ArrowUp` open the popup. `ArrowLeft` and `ArrowRight` move between the group's tabbables in DOM order (start segments, end segments, trigger). A mouse press on the group background focuses the segment `focusLast` chooses across both fields, as the date picker does (SD-6 applies: mousedown with `preventDefault`, not `usePress`).
- **D-R13 Trigger name and relationships (`useDateRangePicker.ts` 209-223).** The trigger's `aria-label` is `Calendar` (`en-US.json`), and its `aria-labelledby` is its own ID followed by the label's ID, so the name reads `Calendar Travel dates`. The trigger and the dialog both name the trigger and label. The trigger also has `aria-haspopup="dialog"` (source line 212). The popover writes no `aria-haspopup` for a dialog popup (`popover/index.ts` 140-142), so the picker writes it itself and its lifetime restores it on destroy.
- **D-R14 Trigger and popup lifecycle.** As the date picker's D-11 and D-19: the trigger is a native `button` with `popovertarget` (`triggerAction: 'toggle'`). Opening is observed through the popover's `toggle`. `restoreFocus` is `true`, and `initialFocus` is `none`. `data-ui-trigger` is `date-picker` because the registered vocabulary has no `date-range-picker` (section 8.4).
- **D-R15 Calendar lifetime (`DatePicker.tsx` 273-382; `useDateRangePicker.ts` 265-283).** The calendar attaches when the popup is observed open and detaches when it closes. Its `autoFocus` is `true` (source line 266), so focus enters the focused date, which is the calendar draft, else the accepted range's start, else the placeholder (`defaultFocusedValue`, line 275).
- **D-R16 Open state (D-19 of the date picker).** A controlled `open` is passed to the popover. Each open or close the popover would make is a request, `ui-open-request`, cancelable. Control mode is fixed per attachment; an `update()` that switches it throws `TypeError` and changes nothing. Browser dismissal (Escape, outside press, native `hidePopover()`) is observed, not vetoed (popover contract 4).
- **D-R17 Reset (`useDateRangePicker.ts` 228, 248; `useFormValidationState` through `props.defaultValue`).** Each field receives its endpoint of `defaultValue` as its reset value, so a form reset proposes each endpoint again. Both proposals together restore the default range.
- **D-R18 Submission.** Each endpoint's carrier is `value.toString()` (ISO, zone kept) or `''` when that endpoint is empty. Its `name` is host markup, so `startName` and `endName` are the carriers' `name` attributes and `form` is the carrier's native `form` attribute (native: `useDateRangePicker.ts` 231-232, 250-251).

## 4. API mapping

| Source member (`DateRangePickerProps`, `DateRangePickerState`, `useDateRangePicker`) | Keel | Attribute on `ui-date-range-picker` | Event or token | Notes |
| --- | --- | --- | --- | --- |
| `value`, `defaultValue` (`DateRange`) | `value`, `defaultValue` (`{start, end}` or null) | none (structured) | `ui-value-request`, `ui-value-change` | D-R1. Controlled iff `value !== undefined` at attachment. |
| `placeholderValue` | `placeholderValue` | `placeholder-value` | none | Structure of empty fields and the calendar focus. |
| `minValue`, `maxValue`, `isDateUnavailable` | same | `min-value`, `max-value` (ISO); `isDateUnavailable` is an option | none | To each field (anchor `null`) and to the calendar (anchor as the calendar reports). D-R10. |
| `allowsNonContiguousRanges` | same | `allows-non-contiguous-ranges` | none | To the calendar. |
| `granularity`, `hourCycle`, `hideTimeZone`, `shouldForceLeadingZeros` | same | `granularity`, `hour-cycle`, `hide-time-zone`, `should-force-leading-zeros` | none | To the fields. D-R5, D-R8. |
| `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid` | `disabled`, `readOnly`, `required`, `invalid` | `disabled`, `readonly`, `required`, `invalid` | `disabled`, `readonly`, `invalid` tokens on the root | Read-only and disabled disable the trigger (`useDateRangePicker.ts` 217). |
| `validate`, `validationBehavior` | same | `validation-behavior` | form family | D-R10. |
| `name`, `startName`, `endName`, `form` | not options | none (markup) | native | D-R18. |
| `shouldCloseOnSelect` | same (boolean or callback) | `close-on-select` (presence; `false` only as an option) | none | D-R6. |
| `isOpen` (controlled), `onOpenChange`, `onOpenRequest` | `open` (controlled iff defined); `ui-open-request` `{value, reason, originalEvent?}` (cancelable); `ui-open-change` `{open}` | none | `ui-open-request`, `ui-open-change` | D-R16. |
| `defaultOpen`, `setOpen` | `defaultOpen`; `show(invoker?)`, `hide()`, `open` (readout) | `default-open` | `ui-open-change` | D-R16. |
| `pageBehavior`, `firstDayOfWeek` | same | `page-behavior`, `first-day-of-week` | none | To the calendar. |
| `locale`, `timeZone` | same | `locale`, `time-zone` | none | Default is the root's `lang`. |
| child `RangeCalendar.commitBehavior` | `calendarCommitBehavior` (D-R4, proposal) | `calendar-commit-behavior` | none | Forwarded unchanged. |
| `DateRangePickerState.setDateRange` (calendar choice) | calendar choice (internal) | none | `ui-value-request` with the calendar's reason. D-R5. |
| `setDate`, `setDateTime` (field edits) | endpoint requests (internal) | none | `ui-value-request` with the field's reason. D-R3. |
| `setTime`, `setTimeRange`, `setValue` | not ported | none | none | No caller in `DatePicker.tsx` (SD-R10). |
| `DateRangePickerRenderProps` (`isFocusWithin`, `isFocusVisible`, `isOpen`, `isInvalid`, `isDisabled`, `isReadOnly`, `isRequired`, `state`) | none | none | `disabled`, `readonly`, `invalid` tokens; `data-ui-state` | Render props belong to React. |
| `DateRangePickerContext`, `DateRangePickerStateContext` | element and handle | none | none | No React API (brief). |
| `formatValue` (`{start, end}`) | description part text | none | none | D-R11. |
| Inherited DOM members (`filterDOMProps`, global) | host attributes on the root | host-owned | none | Native; not written by the controller. |

## 5. State machines

Two owners, each one `defineMachine`/`createOwner` (`src/behaviours/date-range-picker/machine.ts`).

**O: open lifecycle** (states `closed`, `open`). Events `OPEN_REQUEST` (command or Alt+Arrow), `OPEN_OBSERVED` (popover `toggle` reports open), `CLOSE_OBSERVED`, `HIDE_REQUEST`, `CONFIG` (disabled). The table is the date picker's O table (its section 5) with the attach and detach effects of this family. The calendar attaches on `OPEN_OBSERVED` and detaches on `CLOSE_OBSERVED`, which also sends `CLOSED` to V.

**V: range value, endpoint drafts and calendar draft** (states `settled`, `draft`). The `draft` state means a calendar range awaits its times. Context: `value` (accepted range or null), `ends` (endpoint drafts), `picking` (calendar draft), `controlled`, `granularity`.

| State | Event | Guard | Next | Effects | Disposition |
| --- | --- | --- | --- | --- | --- |
| settled, draft | EXTERNAL | any | settled when the value is non-null | `sync`; `ends` and `picking` cleared when the value is non-null; a null value keeps a partial draft | accepted (uncontrolled ignores the value field) |
| settled | ENDPOINT | candidate complete and different | settled | `ask(candidate, reason)` | accepted |
| settled | ENDPOINT | candidate complete, same as accepted | settled | none | ignored `unchanged` |
| settled | ENDPOINT | candidate incomplete, accepted range held, value null | settled | `ask(null, candidate drafts, reason)` | accepted |
| settled | ENDPOINT | candidate incomplete, no accepted range | settled | `sync` (the drafts change) | accepted |
| settled | CALENDAR | value null (clear), something to clear | settled | `ask(null, empty drafts, reason)` | accepted |
| settled | CALENDAR | value null, nothing to clear | settled | none | ignored |
| settled | CALENDAR | no time granularity | settled | `ask(range, empty drafts, reason)`, `hide` if `shouldClose` | accepted |
| settled | CALENDAR | time granularity, `shouldClose` or accepted range has times | settled | `ask(range with times, reason)`, `hide` if `shouldClose` | accepted |
| settled | CALENDAR | time granularity, not `shouldClose`, no accepted times | draft | `sync` | accepted |
| draft | CALENDAR | any | as settled | as settled | accepted |
| settled, draft | ANSWER accepted, uncontrolled | value changed | settled; drafts cleared when the value is complete | `sync`, `commit` (`ui-value-change`) | accepted |
| settled, draft | ANSWER accepted, uncontrolled | value unchanged | settled | `sync` | accepted |
| settled, draft | ANSWER accepted, controlled | none | settled; calendar draft cleared | `sync` | accepted (the host's `update` supplies the value) |
| settled, draft | ANSWER refused | none | unchanged (drafts kept) | none | ignored `refused` |
| draft | CLOSED | value null, time granularity | settled | `ask(range with placeholder times, close)` | accepted |
| settled | CLOSED | none | unchanged | none | ignored |

The `ask` effect is answered synchronously by the owner: the owner runs `onValueRequest` (through the element, a `ui-value-request` event whose `preventDefault()` refuses), then sends `ANSWER`. The field's request handler returns the decision that was just made, because the date field needs a boolean from its handler. The calendar's handler returns nothing, because the calendar is controlled; the picker updates it with the next `sync`.

## 6. Ownership

| Node | Written by | Attributes and styles | Restoration |
| --- | --- | --- | --- |
| root (`ui-date-range-picker`) | picker (`data-ui-root`, `readonly`/`disabled`/`invalid` tokens); popover (`disabled`, `open` tokens) | `data-ui-root="date-range-picker"` (written last), `data-ui-state` tokens | Lifetime restores tokens and the root attribute. |
| group | picker | `role`, `aria-labelledby`, `aria-describedby` (tokens), `aria-disabled` | Lifetime restores each. |
| start-field, end-field | picker (`role` only when absent, `aria-label`); date field (carrier, `disabled`, `data-ui-state`) | as listed | Picker restores its two; the date field restores its own. |
| trigger | picker (`id` only when absent, `aria-label` only when the host has none, `aria-labelledby`, `aria-describedby`, `aria-haspopup`); popover (`aria-expanded`, `aria-controls`, `disabled`, `popovertarget`) | as listed | Restored on destroy; host writes after attachment survive (DATE-RANGE-PICKER-014). |
| dialog | picker (`id` when absent, `aria-labelledby` tokens) | as listed | Restored on destroy. |
| description | picker (text, when a complete range is accepted) | text | On destroy, the host's text comes back when the picker's text is still in place. |
| popup | popover (`style` geometry, `data-ui-placement`, `data-ui-trigger`); `html` scroll lock while modal | `POSITION_STYLE_PROPERTIES`; `html` longhands | Popover restores. |
| fields | date field and form family | segments, carriers | Date field restores. |
| calendar | range calendar, while open | cells, `data-ui-range`, `aria-description`, `tabindex` | Calendar destroyed on close and on picker destroy. |

Destroy stops both owners, detaches the calendar, and destroys the popover and both fields. The picker writes no style of its own.

## 7. Acceptance matrix

**44 cases** in `tests/browser/date-range-picker.spec.js`, one or more per row, each title starting with its requirement ID. Loops produce the variants. Every case passed in Chromium, Firefox and WebKit (one Playwright worker, file run once per engine). Browser harness checks (`componentFile`, `expectReleased`) ran in every case.

| Requirement | Cases | What the cases cover |
| --- | --- | --- |
| DATE-RANGE-PICKER-001 | 4 | Pointer selection of a start then an end (one request, both carriers, closes); typed endpoints in start-first and end-first order (the second endpoint raises four requests, one per year digit); a typed end after a calendar range. |
| DATE-RANGE-PICKER-002 | 5 | Empty (two empty submissions); partial (one endpoint submits, no request); reversed (accepted, both endpoints invalid, both submitted as given); equal endpoints (valid); host refusal (`preventDefault` keeps value, fields and submission). |
| DATE-RANGE-PICKER-003 | 3 | An unavailable date inside a range refused when non-contiguous ranges are not allowed; the same range accepted when they are; the availability callback receives `null` at rest and the chosen start while choosing. |
| DATE-RANGE-PICKER-004 | 3 | Escape mid-selection under each of `select`, `clear` and `reset`: no commit, no request. Covers the close path only (section 8.2). |
| DATE-RANGE-PICKER-005 | 4 | A complete range closes by default; `shouldCloseOnSelect: false` keeps the popup open; a callback read once per selection; a time-granular draft commits once with the placeholder times on close with reason `close`, and focus restoration commits nothing else. |
| DATE-RANGE-PICKER-006 | 2 | A host range replaced while the start field is mid-edit wins and the typed digits are discarded; a locale change while choosing keeps the anchor and the calendar heading follows (`Januar`). |
| DATE-RANGE-PICKER-007 | 6 | Custom `startName` and `endName` (no shared name); external `form` association; disabled blocks trigger, popup and carrier; read-only keeps the range and blocks opening; required blocks submission while empty (`checkValidity` false) and allows it once both ends are set; form reset restores the default range. |
| DATE-RANGE-PICKER-008 | 3 | Escape in a native `dialog` closes only the popup; dismissal by Escape and by `hide()` each restore focus to the trigger. |
| DATE-RANGE-PICKER-009 | 2 | No stylesheet and the root's data-ui-root; each endpoint field renders only after its own descriptor is acknowledged (with its own part name). |
| DATE-RANGE-PICKER-010 | 3 | Trigger name (`Calendar`), group name, endpoint names (`Start Date`, `End Date`), description after selection (`Selected Range: January 14 to 20, 2026`); German locale (`Kalender`, `Ausgewählter Bereich: 14 bis 20. Januar 2026`); options assigned before the first connection apply at attachment. |
| DATE-RANGE-PICKER-011 | 3 | Replacing the snapshot reverts omitted fields (`shouldCloseOnSelect` back to default); a label change plus `refresh()` renames the trigger's accessible name (`Calendar Stay dates`); one completed selection raises exactly one request. |
| DATE-RANGE-PICKER-012 | 1 | The controlled value: a refused range keeps the host value, an accepted one converges, and an options update raises no request. The picker has one value channel, so no other channel is marked not applicable. |
| DATE-RANGE-PICKER-013 | 1 | Removed mid-selection and reinserted: closed, and the next selection commits once with one request. |
| DATE-RANGE-PICKER-014 | 2 | Two pickers keep values and events separate (one picker's four requests, none for the other); destroy removes the picker's own trigger attributes (`aria-label`, `aria-labelledby`, `aria-haspopup`) and keeps a host write (`data-host`). |
| DATE-RANGE-PICKER-015 | 2 | A pointer sequence over two pickers, run in the order A,B,A,B and in B,A,B,A on one page, leaves each picker with the expected range and no popup open. |

## 8. Source differences and evidence gaps

### 8.1 Source differences (recorded)

- **SD-R1.** Endpoint roots are `start-field` and `end-field` (section 2 (a)).
- **SD-R2.** A partial endpoint edit does not change the accepted value. The date field commits only committable values (`date-field` 9.4, source line 338), so the accepted range stays at its last complete value while one endpoint shows a partial buffer. The source behaves the same way (its `setDateTime` is called only for committed values).
- **SD-R3.** Reversed ranges are accepted and invalid, as in the source; the reversed message is the source's `rangeReversed`.
- **SD-R4.** Validation messages go through each date field's own validation display, not a group-level error surface (`FieldErrorContext`, `useDateRangePicker.ts` 277-280). The picker has no error part.
- **SD-R5.** The source passes `minValue`, `maxValue` and `isDateUnavailable` to the validation state only, not to the field props (`useDateRangePicker.ts` 109-149). Keel passes them to each field, which reports the same messages (`rangeUnderflow`, `rangeOverflow`, `unavailableDate`) through its own validation.
- **SD-R6.** The description omits the era and leading-zero options of `getFormatOptions` (`utils.ts` 184-229). Other field options are forwarded through the locale's default ordering.
- **SD-R7.** A calendar `null` (clear) is proposed as a clear of the accepted range. The source's `setDateRange` is typed for a `DateRange` (`useDateRangePickerState.ts` 173), so its `null` path is not defined by the source. Keel defines it and the range calendar's `clear` policy requires it (range-calendar 5.2 rule 2).
- **SD-R8.** `required` applies to each endpoint, so an empty endpoint is reported missing, where the source reports one range-level requirement. Both block submission.
- **SD-R9.** The endpoint names are `aria-label` on the picker-owned field roots, not on the source's field group props (`useDateRangePicker.ts` 109-117).
- **SD-R10.** `setTime`, `setTimeRange` and `setValue` are not ported (no caller in `DatePicker.tsx`).
- **SD-R11.** Closing with the calendar's own anchor set ends the session with no request: the range calendar ends the session on destroy (range-calendar 3.2). The source unmounts the popover contents without a request (`DatePicker.tsx` 224-235).
- **SD-R12.** Trigger press while open closes (`popovertarget` toggle), as date-picker SD-14. A modal popover covers the page, so the trigger cannot be pressed while open.
- **SD-R13.** `ui-view-change` detail gains `part` (`start`, `end` or `calendar`), as date-picker SD-15, and `refresh({part})` accepts the same names.
- **SD-R14.** `modal` is not composed (section 1), as date-picker SD-10.
- **SD-R15.** `aria-haspopup="dialog"` is written by the picker (source line 212); the popover writes none for dialogs (D-R13).
- **SD-R16.** The trigger's `data-ui-trigger` is `date-picker`, because the registered vocabulary has no range value (section 8.4, CI-1).
- **SD-R17.** The description's dates come from the source's `formatRangeToParts` algorithm, which splits its output; the German result (`14 bis 20. Januar 2026`) is the output of that algorithm on this runtime's Intl data, and an Intl data update could change its split.

### 8.2 Evidence gaps (no passing case)

- **EG-1.** `commitBehavior` triggers `outside-release` and `blur` are not reachable through the picker. A managed modal popover dismisses on an outside press (`popover/index.ts` 260-270) and on focus leaving the popup (`closeOnFocusOut`, default `true`), and both run before the range calendar's trigger can commit. Case 004 covers the close path only. The child's own suite covers the two triggers.
- **EG-2.** Host-rendered calendar descriptors (`part: 'calendar'`) are not rendered by a host. The calendar is generated in every case. The host-rendered field path is covered (009).
- **EG-3.** Dismissal by outside press and nesting inside a popover or a modal overlay are not run. Case 008 covers a native `dialog` and two causes (Escape, `hide()`).
- **EG-4.** Stale completions (a request answered after a host update) are not raced; the controller's epoch rule is covered only by the field's own specification.
- **EG-5.** Nested component boundaries excluded from `owned()` queries under a replaced snapshot (011) are not exercised.
- **EG-6.** Cell-level availability that changes with the anchor is not asserted; case 003 asserts the callback's arguments and the allowed/refused outcome only.
- **EG-7.** Case 013 covers one disconnect-and-reconnect, not the replacement of the fixture followed by the old trigger.
- **EG-8.** Case 015 runs two fixed orders, not every permutation.
- **EG-9.** Case 010 sets `options` on the element before the harness connects it, which is the connection order the case names. It does not reproduce an upgrade: the bundle defines the element at load, so a property assigned before definition is not exercised.
- **EG-10.** Assistive technology is not tested; names and relationships are read from the DOM and `getByRole`.
- **EG-11.** Right-to-left layout is not run.
- **EG-12.** Only `de-DE` is asserted among the 34 locales. The other 33 strings are copied from the date picker's table and the stately table without a browser check.
- **EG-13.** The root `npm run check` was not run (the brief limits this worker to its own spec). `npx tsc -p tsconfig.json --noEmit` and the Biome check on the family's paths pass.

### 8.3 Coverage boundary

Dates and times are a bounded set of forms (calendar date, zoned date-time, date-time without zone). The suite runs calendar dates and date-times without a zone. It does not run zoned values, other calendar systems, or the era segment (`showEra`).

### 8.4 Contract issues for the orchestrator

1. **CI-1 `data-ui-trigger`.** The picker writes `date-picker`. Adding `date-range-picker` to `TRIGGER_TYPES` is a registry change (`popover/options.ts`), so it is not made here. Decide whether to add it.
2. **D-R4 `calendarCommitBehavior`.** A new additive option on the picker, forwarded unchanged to the child. The brief requires each child policy to be reachable through the picker, and the source's picker has no way to set it. The alternative is to leave the policy at the child default and mark 004's policies as not applicable. Decide whether the option stays.
3. **SD-10 and the brief's `modal` dependency.** Confirm that `modal` is not composed here, as the date picker was not.
4. **Popover `aria-haspopup`.** The popover writes no `aria-haspopup` for dialog popups (`popover/index.ts` 140-142). The date picker's trigger has the same gap against source line 212. Recommend that the date picker adopt the picker's write, and that the popover's rule be revisited.
5. **Strings.** The range strings (`startDate`, `endDate`, `selectedRangeDescription`, `calendar`) are imported from `../date-picker/strings`, and the reversed message is a new local table (`strings.ts`, stately intl). Moving the 34-locale table into a shared module would avoid the cross-family import; not done here.
6. **SD-R5 and SD-R8.** Confirm that passing `minValue`, `maxValue` and `required` to each date field, rather than only to validation, is the intended composition.

## Orchestrator review (revision 1)

- Accepted: D-R4 (`calendarCommitBehavior`, additive), CI-1 (`data-ui-trigger` reports `date-picker`), SD-10 (no modal, as date-picker), the range strings imported from date-picker, SD-R5 and SD-R8. Approved change to date-picker: its trigger writes `aria-haspopup="dialog"` (useDatePicker.ts 191).
