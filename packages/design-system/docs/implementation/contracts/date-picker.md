# Date picker family contract

Status: **implemented, not frozen.** Written and implemented by the `date-picker` worker (attempt `date-picker-1`, branch `comp/date-picker`, base `cbc1d1c`). The orchestrator reviews, decides the items in section 8.4, hashes and freezes it. Nothing here is a claim that the family is verified; section 7 states what the browser suite exercised.

Source: react-spectrum at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Files cited below: `DatePicker.tsx` (RAC), `useDatePicker.ts`, `useDatePickerGroup.ts`, `useDatePickerState.ts`, `HiddenDateInput.tsx`, `utils.ts` (react-stately datepicker), `intl/datepicker/en-US.json`. Line numbers refer to those files as fetched at that commit.

## 1. Identity and authority

- **Tag and part.** `ui-date-picker`. Owned part: `DatePicker` (the root). The root is also the popover root.
- **Closest integrated family.** `select` for the trigger and the popover lifecycle (popover options `triggerType`, `triggerAction: 'toggle'`, `restoreFocus`, `initialFocus: 'none'`). `combobox` for composing a popover around a text-editing owner. `date-field` for the field group rules (form group mode, D-065, validation display, `value` carrier).
- **Dependencies, used through their public exports only.** `attachDateField` (segments, value carrier, validation), `attachPopover` (visibility, placement, dismissal, focus restoration), `attachCalendar` (grid, attached while the popup is open, `generateParts`), `tabbables` (group arrow keys). `modal` is not composed; see SD-10.
- **Level.** 4, a composite. Two flat owners (section 5). No new event names, state tokens, extensions or shared services. The picker reuses `ui-value-request`, `ui-value-change`, `ui-open-change` and `ui-view-change` from `UI_EVENTS`.

## 2. Anatomy

```html
<form>
<ui-date-picker id="p" lang="en-US" generate-parts>
  <span id="p-label" data-ui-part="label">Date</span>
  <div data-ui-part="group">
    <div data-ui-part="field">
      <div data-ui-part="input"></div>            <!-- date field segments (host or generated) -->
      <input type="hidden" data-ui-part="value" name="date">
    </div>
    <button type="button" id="p-trigger" data-ui-part="trigger">Choose</button>
  </div>
  <span id="p-desc" data-ui-part="description"></span>   <!-- optional -->
  <div id="p-popup" data-ui-part="popup" popover="auto">
    <div id="p-dialog" role="dialog" data-ui-part="dialog">
      <div data-ui-part="calendar">                 <!-- attached while open -->
        <header>
          <button type="button" data-ui-part="previous">Previous</button>
          <h2 data-ui-part="heading"></h2>
          <button type="button" data-ui-part="next">Next</button>
        </header>
        <table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>
      </div>
    </div>
  </div>
</ui-date-picker>
</form>
```

Plain JavaScript: `import { attachDatePicker } from '<pkg>/behaviours/date-picker'`, then `attachDatePicker(root, options)` returns `{update, refresh, destroy, show, hide, focus, value, open}`. The element `<ui-date-picker>` wraps the same function.

**Deliberate differences from the brief's anatomy.** (a) The brief's `<div data-ui-part="input">` is the field's segment container, so the picker wraps it in a `field` root that `attachDateField` owns. (b) The brief's `<ui-calendar>` is a plain `calendar` part. A registered `ui-calendar` would attach itself and collide with the picker's attachment. (c) The picker has no hidden `value` of its own: the date field's `value` carrier is the only form participant, so a value is never submitted twice (contract rule 9 of shared rules). (d) The brief's `aria-label="Choose date"` is not used; see D-6.

## 3. Decisions

Each decision says what Keel does, then the source it follows, then any difference.

- **D-1 Value ownership (`useDatePickerState.ts` 98-102, 105, 114-119).** The accepted value is owned by the picker's V owner. A controlled picker (`value` defined at attachment) takes its value from the host. An uncontrolled picker commits to `defaultValue`. The date field and the calendar receive the accepted value as an input; neither owns it.
- **D-2 Request and commit (`useDatePickerState.ts` 162-167, 170-190).** Every change is a `ui-value-request` (cancelable; `onValueRequest` returning `false` refuses it). An accepted uncontrolled change commits and emits `ui-value-change`. An accepted controlled change waits for the host's `update()`. A refusal leaves the accepted value unchanged. Reasons: the field's reason (`input`, `increment`, `decrement`, `page`, `home`, `end`, `clear`, `blur`, `reset`), `select` for a calendar choice, `close` for a draft committed on close.
- **D-3 Calendar choice (`useDatePickerState.ts` 170-190).** Without a time part, the chosen date is asked for at once. With a time granularity, the date commits with the time already in the value, or with the placeholder time when the popup closes (`shouldClose`); otherwise it waits as a draft. The popup closes only when `shouldClose` is true.
- **D-4 `shouldCloseOnSelect` (`useDatePickerState.ts` 40, 109, 171-172).** Boolean or callback, default `true`. The callback is read once per selection, from the options in force when the selection starts. A host replacement made inside the callback applies to later selections; it does not change the current one (the source's closure does the same). Documented in DATE-PICKER-003.
- **D-5 Close commits a draft (`useDatePickerState.ts` 212-224).** Closing with no value and a draft commits the draft with the placeholder time, which is the placeholder's time when it has one, else midnight (`utils.ts` 231-237).
- **D-6 Trigger name (`useDatePicker.ts` 188-198).** `aria-label` is `Calendar` (`en-US.json`), and `aria-labelledby` is the trigger's own ID followed by the label's ID, so the accessible name reads "Calendar Date". A host `aria-label` on the trigger is kept and no `aria-label` is written. The brief's example "Choose date" is not the source's string; the source wins.
- **D-7 Trigger and dialog relationships (`useDatePicker.ts` 188-202).** The trigger is `aria-haspopup`, `aria-expanded` and `aria-controls` (popover, `triggerAttributes`), with `popupType: 'dialog'`. The dialog is named by the same two IDs. Space-separated lists use `life.tokens` (D-068).
- **D-8 Group (`useDatePicker.ts` 137-156).** The group has `role="group"`, `aria-labelledby` (label), `aria-describedby` (description when it has text) and `aria-disabled="true"` when disabled. Its keyboard handling is suppressed while open (`useDatePicker.ts` 142-155).
- **D-9 Keyboard on the group (`useDatePickerGroup.ts` 22-76).** `Alt+ArrowDown` and `Alt+ArrowUp` open the popup. `ArrowLeft` and `ArrowRight` move to the previous or next tabbable in the group (the segments and the trigger), in DOM order. Other keys belong to the segments.
- **D-10 Press on the group (`useDatePickerGroup.ts` 79-130).** A mouse press on the group (not on the trigger) focuses the segment `focusLast` chooses: the segment before the clicked one, or the last segment, then back over the run of empty segments to its first member. Touch and pen do this on release. Difference: the mouse press is handled on `mousedown` with `preventDefault`, not through `usePress`, and the touch rule is not timed the way `usePress` times it (SD-6).
- **D-11 Trigger and popup lifecycle (popover contract 5.2, 5.3; select family).** The trigger is a native button with `popovertarget` (`triggerAction: 'toggle'`). Opening is observed through the popover's `toggle`. Closing by Escape, outside press, `hide()` or native `hidePopover()` is observed and reconciled. `restoreFocus` is `true`.
- **D-12 Calendar lifetime (`DatePicker.tsx` 224; `useDatePicker.ts` 203-220).** The calendar attaches when the popup is observed open and detaches when it closes, as React Aria mounts and unmounts the popover contents. Its `autoFocus` is `true` (source 204), so focus enters the calendar's focused date, which is the value, else the placeholder, else today (`defaultFocusedValue`).
- **D-13 Field value and validation (`useDatePicker.ts` 163-185; `useDatePickerState.ts` 146-160).** The field is controlled by the accepted value. `minValue`, `maxValue`, `isDateUnavailable`, `invalid`, `required`, `validate` and `validationBehavior` go to the date field, which owns the messages (date-field A-5, D-065). The picker's `invalid` token is mirrored from the field's root state (see SD-16).
- **D-14 Reset (`useDatePicker.ts` 169).** The field receives the picker's `defaultValue` as its reset value, so a form reset proposes it (date-field 6, reason `reset`).
- **D-15 Description (`useDatePicker.ts` 100-105; `en-US.json`).** `Selected Date: {date}` is written into an optional `description` part when the picker has a value, and referenced from the group and the trigger. The date is the value formatted in its zone, with the time when the granularity has one (source `formatValue`, `useDatePickerState.ts` 227-235; difference SD-8).
- **D-16 Granularity (`useDatePickerState.ts` 105-108; `utils.ts` 285-291).** A value with a minute field is `minute` granularity, otherwise `day`. An explicit `granularity` option wins. A time-granular picker shows the time segments through the date field.
- **D-17 Host rendering (calendar CA-01/CA-03, date-field A-6).** The picker forwards each child's `ui-view-change` as its own `ui-view-change` with `part: 'field' | 'calendar'` added to the detail. The host acknowledges with `refresh({viewRevision, part})`. Without `part`, `refresh()` refreshes every child. `generateParts` is forwarded to both children (default off).
- **D-18 Not a native form participant of its own.** The date field's carrier is the only `name` (SD-3).
- **D-19 Open state (`useDatePickerState.ts` 97, 223; `useOverlayTriggerState`; popover `open` and `onOpenRequest`).** A controlled `open` is passed to the popover, as select does. Each open or close the popover would make is a request, with `reason` from the popover's reason union (`trigger`, `command`, `escape`, `outside-press`, `native`). The element emits it as a cancelable `ui-open-request`; `preventDefault()` refuses it and the popup keeps its visibility. Control mode is fixed per attachment: an `update()` that switches it throws `TypeError`. `defaultOpen` shows the popup at attachment and focuses the calendar. Browser dismissal (Escape, outside press, native `hidePopover()`) is observed, not vetoed, as the popover contract (section 4) states.

## 4. API mapping

| Source member (`DatePickerProps`, `DatePickerState`, `useDatePicker`) | Keel | Attribute on `ui-date-picker` | Event or token | Notes |
| --- | --- | --- | --- | --- |
| `value`, `defaultValue` | `value`, `defaultValue` (`DateInput`, `null` allowed) | `default-value` (`defaultValue` only) | `ui-value-request`, `ui-value-change` | D-1, D-2. Controlled iff `value !== undefined` at attachment. |
| `placeholderValue` | `placeholderValue` | `placeholder-value` | none | Sets field structure and the calendar focus when empty. |
| `minValue`, `maxValue`, `isDateUnavailable` | same | `min-value`, `max-value` | none | Passed to the field and the calendar. |
| `granularity`, `hourCycle`, `hideTimeZone`, `shouldForceLeadingZeros` | same | `granularity`, `hour-cycle`, `hide-time-zone`, `should-force-leading-zeros` | none | To the field. D-16. |
| `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid` | `disabled`, `readOnly`, `required`, `invalid` | `disabled`, `readonly`, `required`, `invalid` | `disabled`, `readonly`, `invalid` tokens on the root | Read-only and disabled disable the trigger. |
| `validate`, `validationBehavior` | same | `validation-behavior` | form family | To the field. |
| `name`, `form`, `autoComplete` | not options | none | native | Host markup on the field's `value` carrier (SD-3). |
| `isOpen` (controlled), `onOpenChange`, `onOpenRequest` | `open` (controlled iff defined at attachment); `ui-open-request` `{value, reason, originalEvent?}` (cancelable); `ui-open-change` `{open}` | none (`open` is an option, never an attribute) | `ui-open-request`, `ui-open-change` | D-19. |
| `defaultOpen`, `setOpen` (commands) | `defaultOpen`; `show(invoker?)`, `hide()`; `open` (readout) | `default-open` | `ui-open-change` | D-19. |
| `shouldCloseOnSelect` | `shouldCloseOnSelect` (boolean or callback) | `close-on-select` (presence; `false` only as an option) | none | D-4. |
| `pageBehavior`, `firstDayOfWeek` | same | `page-behavior`, `first-day-of-week` | none | To the calendar. |
| `locale`, `timeZone` | same | `locale`, `time-zone` | none | Default is the root's `lang`. |
| `autoFocus` (`DatePickerProps`) | not implemented | none | none | SD-9. |
| `DatePickerRenderProps` (`isFocusWithin`, `isFocusVisible`, `isOpen`, `state`) | none | none | none | Render props belong to React; no selector or token. |
| `DatePickerState.setDateValue` | calendar choice (internal) | none | `ui-value-request` reason `select` | D-3. |
| `DatePickerState.setTimeValue` / `selectTime` | not ported | none | none | No caller in `DatePicker.tsx`; SD-5. |
| `DatePicker` root / `DatePickerContext` / `DatePickerStateContext` | element and handle | none | none | No React API (brief). |
| Inherited DOM members (`filterDOMProps`, `global: true`) | host attributes on the root | host-owned | none | Native; not written by the controller. |

## 5. State machines

Two owners, each one `defineMachine`/`createOwner` (`src/behaviours/date-picker/machine.ts`).

**O: open lifecycle** (states `closed`, `open`). Events and effects: `OPEN_REQUEST` (command or Alt+Arrow), `OPEN_OBSERVED` (popover `toggle` observed open), `CLOSE_OBSERVED`, `HIDE_REQUEST`, `CONFIG` (disabled).

| State | Event | Guard | Next | Effects | Disposition |
| --- | --- | --- | --- | --- | --- |
| closed | OPEN_REQUEST | not disabled | closed (until observed) | `show(invoker)` | accepted |
| closed | OPEN_REQUEST | disabled | closed | none | ignored `disabled` |
| closed | OPEN_OBSERVED | none | open | `attach-calendar` | accepted |
| open | OPEN_REQUEST, OPEN_OBSERVED | none | open | none | ignored `already open` |
| open | HIDE_REQUEST | none | open (until observed) | `hide` | accepted |
| open | CLOSE_OBSERVED | none | closed | `detach-calendar`, `closed` (value owner settles a draft) | accepted |
| closed | HIDE_REQUEST, CLOSE_OBSERVED | none | closed | none | ignored |
| any | CONFIG | none | same | none | accepted |

**V: value and draft** (states `settled`, `draft`). Context: `value` (accepted), `draft`, `controlled`, `granularity`.

| State | Event | Guard | Next | Effects | Disposition |
| --- | --- | --- | --- | --- | --- |
| settled, draft | EXTERNAL | any | settled and draft cleared only for a non-null value | `sync` | accepted (uncontrolled ignores the value field; a controlled `null` keeps a draft) |
| settled | CHOOSE | no time part | settled | `ask(date, select)`, `hide` if shouldClose | accepted |
| settled | CHOOSE | time part, or shouldClose | settled | `ask(combine(date, time or placeholder), select)`, `hide` if shouldClose | accepted |
| settled | CHOOSE | time part, not shouldClose, no time | draft | none | accepted |
| draft | CHOOSE | any | as above | as above | accepted |
| settled, draft | ANSWER accepted, controlled | none | settled; draft cleared | `sync` | accepted |
| settled, draft | ANSWER accepted, uncontrolled | value changed | settled; draft cleared; value set | `sync`, `commit` (`ui-value-change`) | accepted |
| settled, draft | ANSWER refused | none | unchanged (draft kept) | none | ignored `refused` |
| draft | CLOSED | value null, time part | settled | `ask(combine(draft, placeholder), close)` | accepted |
| settled | CLOSED | none | unchanged | none | ignored |

Ordering. A field request is answered synchronously (the field needs a boolean from its handler), so the picker asks the host, then sends `ANSWER`. A calendar choice is an `ask` effect answered after the transition. The `hide` effect runs in a microtask, so the calendar that asked is not torn down inside its own request. A host `update()` during a request is queued by the owner.

## 6. Ownership

| Node | Written by | Attributes and styles | Restoration |
| --- | --- | --- | --- |
| root (`ui-date-picker`) | picker (`data-ui-root`), popover (`disabled`, `open` tokens), picker (`readonly`, `invalid` tokens) | `data-ui-root="date-picker"` (written last), `data-ui-state` tokens | Lifetime restores tokens and the root attribute. |
| group | picker | `role`, `aria-labelledby`, `aria-describedby` (tokens), `aria-disabled` | Lifetime restores each attribute or token. |
| trigger | picker (`id` only when absent, `aria-label` only when the host has none, `aria-labelledby`, `aria-describedby`); popover (`aria-expanded`, `aria-controls`, `aria-haspopup`, `disabled`, `popovertarget`) | as listed | Restored on destroy; host writes after attachment survive (DATE-PICKER-014). |
| dialog | picker (`id` when absent, `aria-labelledby` tokens) | as listed | Restored on destroy. |
| description | picker (text only, when it has a value) | text | On destroy, the text the description had before the picker's first write comes back, if the picker's text is still in place (DATE-PICKER-014). |
| popup | popover (`style` geometry, `data-ui-placement`, `data-ui-trigger`) | `POSITION_STYLE_PROPERTIES`; `html` scroll lock while modal (popover 5.5) | Popover restores. |
| field | date field and form family | segments, carrier `value` and `disabled`, `data-ui-state` | Date field restores. |
| calendar | calendar family, while open | cells, `aria-selected`, `data-ui-state`, `tabindex` | Calendar destroy on close and on picker destroy. |

Destroy stops both owners, detaches the calendar, and destroys the popover and the field. The picker writes no style of its own.

## 7. Acceptance matrix

49 cases, one per row, each title starting with its requirement ID. Loops produce the variants (empty and populated; pointer and keyboard; accepted and refused). Each case passed in Chromium, Firefox and WebKit, one Playwright worker, file run `date-picker.spec.js`.

| Requirement | Cases | What the cases cover |
| --- | --- | --- |
| DATE-PICKER-001 | 9 | Empty and populated, by pointer and by Enter; Alt+ArrowDown; a real press on the group background focusing the first segment of the empty run; controlled open refused by the host; controlled open accepted by the host, then closed by the host; `default-open` at attachment. Value unchanged; focus on the right calendar date. |
| DATE-PICKER-002 | 4 | Popup choice updates field and form; field ArrowUp updates popup on reopen; controlled refusal keeps host value; controlled acceptance converges. |
| DATE-PICKER-003 | 4 | Default closes; `shouldCloseOnSelect: false` stays open; callback read once per selection; host replacement during the callback. |
| DATE-PICKER-004 | 4 | Escape returns focus; outside press closes and restores focus to the trigger (popover rule); `hide()` restores focus; native `hidePopover()` reports `ui-open-change` true then false. |
| DATE-PICKER-005 | 2 | One Escape closes the picker inside a native dialog and leaves the dialog open; a trigger removed while open is never focused. |
| DATE-PICKER-006 | 4 | Disabled blocks trigger, segments, form value; read-only keeps value and blocks opening and editing; invalid token on root and field; required blocks an empty form. |
| DATE-PICKER-007 | 4 | Host value replacement while open moves field, form and calendar selection; locale change keeps value; obsolete field acknowledgement ignored; time draft discarded on close with no value. |
| DATE-PICKER-008 | 3 | Date-only submits `YYYY-MM-DD` and reset restores default; zoned value keeps its zone; submit event carries the value. |
| DATE-PICKER-009 | 2 | No stylesheet, composed roots present; field renders only after the host acknowledges its descriptor. |
| DATE-PICKER-010 | 3 | Accessible names (`Calendar Date`, group `Date`); German locale names and description (`Kalender Date`, `Ausgewähltes Datum: 14. März 2026`); options set before upgrade apply. |
| DATE-PICKER-011 | 3 | Options snapshot replacement reverts omitted fields; one selection gives one `ui-value-request`; label change and refresh rename the group and trigger. |
| DATE-PICKER-012 | 1 | Controlled channel (the picker's value only): refusal, synchronous host acceptance, then an options replacement with no `ui-value-request`. The picker has no second value channel, so no other channel is marked not applicable. |
| DATE-PICKER-013 | 1 | Disconnect while open, reconnect the same element, open and focus today. |
| DATE-PICKER-014 | 3 | Two pickers keep values, IDs and events; destroy restores controller attributes and keeps later host writes; destroy returns the description text. |
| DATE-PICKER-015 | 2 | Two sequences (pointer selection; keyboard Enter then Escape) run on one page in the order A,B,A,B and in the reverse order B,A,B,A; each step leaves no picker behind (EG-3). |

Browser harness checks (`componentFile`, `expectReleased`) ran in every case: no stray style, no unreleased resource, no uncaught error, no console error.

## 8. Source differences and evidence gaps

### 8.1 Source differences (recorded)

- **SD-1.** Trigger name is the source's `Calendar` (D-6). The brief's `Choose date` is not used.
- **SD-2.** The date field's segment container has no name of its own. In the source, `fieldProps` names the group with the label (`useDatePicker.ts` 163-167). Here the picker's `group` carries `aria-labelledby` and the container is a nested `role="group"` without a name.
- **SD-3.** No autofill-only hidden input. The source's `HiddenDateInput` sets `form=""` so it never submits (`HiddenDateInput.tsx` 113), and is for browser autofill only. Not reproduced; autofill of the picker's value is lost. The field's `value` carrier is the single form participant.
- **SD-4 (resolved, D-19).** Controlled `open` is implemented through the popover's `open` and `onOpenRequest`. Browser dismissal (Escape, outside press, native `hidePopover()`) is observed and cannot be vetoed: a residual difference from the source's `onOpenChange`, recorded here.
- **SD-5.** `setTimeValue` / `selectTime` (`useDatePickerState.ts` 192-198) are not ported; `DatePicker.tsx` never calls them.
- **SD-6.** Group press and arrows are simplified. Press timing is `mousedown` plus `preventDefault` (mouse) and `pointerup` (touch, pen) rather than `usePress`. Arrow navigation uses DOM order, not the source's bounding-rectangle search (`findNextSegment`) for right-to-left.
- **SD-7 (resolved).** All 34 locales of `intl/datepicker/*.json` at the pinned commit are ported verbatim into `strings.ts` (Apache-2.0 header). Lookup: exact tag, then language, then en-US.
- **SD-8.** The description's date format is the source's default field set, built with `Intl.DateTimeFormat` directly, with `hour12` when `hourCycle` is set. Other field options are not forwarded.
- **SD-9.** `autoFocus` (`DatePickerProps`) is not implemented, because the date field has no `autoFocus` option.
- **SD-10.** `modal` (dialog family) is not composed. The source's `DatePicker` uses a `Popover` and a `Dialog` without a `ModalOverlay` (`DatePicker.tsx` 224-235). Its modal behaviour (focus containment, outside-content hiding, scroll lock) comes from `attachPopover` with `nonModal: false`. **Decision for the orchestrator.** The brief lists `modal` as a dependency; the source does not use it here.
- **SD-11.** Calendar is attached per open, not for the picker's lifetime. Equivalent to RAC mounting the popover contents; observable only through the calendar's lifetime.
- **SD-12.** A refused commit keeps a draft (V machine, `ANSWER` refused). The source has no refusal path; this follows the shared rule that a refusal leaves state unchanged.
- **SD-13.** Outside press restores focus to the trigger. This is the popover contract's rule for focus on `document.body` at close (popover 5.3). Orchestrator-accepted: RAC Popover restores focus through `FocusScope`.
- **SD-14.** Trigger press while open closes (`popovertarget` toggle). The source's trigger only sets open. A modal popover covers the page, so the trigger cannot be pressed while open; the difference is not reachable by pointer.
- **SD-15.** `ui-view-change` detail gains `part` so a host can tell the field's descriptor from the calendar's. The event name and the `{view, revision, reason}` shape are unchanged. Orchestrator to confirm (8.4).
- **SD-16.** `required` has no common state token, so the root does not project it. The field carries the requirement through `aria-required` and the form family. `invalid` is mirrored from the field's root token by a mutation observer.
- **SD-17.** Granularity defaults from the current value or placeholder. The source keeps the last non-null value's kind (`useDefaultProps` 298-306). Not kept here.
- **SD-18.** Form reset proposes the picker's `defaultValue` (D-14). Source behaviour, recorded because the field family's reset depends on the option.

### 8.2 Evidence gaps (no passing case)

- **EG-1.** Host-rendered calendar descriptors. The picker forwards calendar `ui-view-change` and accepts `refresh({part: 'calendar'})`, but the suite renders the calendar only with `generateParts`. The field's host-rendered path and its obsolete acknowledgement are covered; the calendar's are not.
- **EG-2.** Locale strings are ported for all 34 locales, but only `de-DE` is asserted in a case (DATE-PICKER-010). The other 33 are copied from the source without a browser check.
- **EG-3.** DATE-PICKER-015 runs two sequences in a fixed order and in the reverse order on one page. It does not run every permutation.
- **EG-4.** Composition inside the dialog family's `attachDialog` and modal overlay. Only a native `<dialog>` is tested (DATE-PICKER-005).
- **EG-5.** While the popup is open, `hideOutside` sets `aria-hidden` on the content outside it (it does not set `inert`). The outside press in the suite lands on the page background; a press on fixture content under the popup is covered by the popup, so that path is not exercised.
- **EG-6.** AT (assistive technology) behaviour is not tested. Accessible names and relationships are read from the DOM.
- **EG-7.** Right-to-left layout (`dir="rtl"`) is not run.
- **EG-8.** The root `npm run check` was not run. The brief limits this worker to its own spec; the root check runs every package and app.

### 8.3 Coverage boundary

Dates and times are a bounded set of forms (calendar date, zoned date-time, date-time without zone); the suite covers each form in one case, not every zone or calendar system.

### 8.4 Contract issues for the orchestrator

1. **Decide SD-10** (compose `modal` or not). The current implementation does not compose it.
2. **Confirm SD-15** (`part` in the `ui-view-change` detail and `refresh({part})`). No registry change is needed.
3. **Confirm the trigger name** (D-6, SD-1) and the descriptive text (SD-7, SD-8).
4. **Confirm the composition shape** for `date-range-picker`: a `group` with one `field` per end, the same popover and calendar lifetime (D-12), and the same owner split (section 5).

## Orchestrator review (revision 1)

- Accepted: SD-10 (the source composes Popover and Dialog, not Modal; the source wins over the brief's dependency list), SD-15 (`part` in the `ui-view-change` detail and in `refresh`, a family-specific extension with no registry change), the anatomy changes in section 2, the source's "Calendar" trigger name (D-6, SD-1), SD-13 (focus returns to the trigger on an outside press, as RAC Popover's FocusScope does), SD-5 and SD-9.
- Required before merge and done in c4a584d: controlled open state (D-19), all 34 source locales, the alternative-order run for DATE-PICKER-015, and real pointer input for the group press.

## Amendment (range picker review, point 4)

The trigger now writes `aria-haspopup="dialog"` (source `useDatePicker.ts` line 191; restored on destroy), and DATE-PICKER-010 gains one case asserting it: the spec now has 50 cases, all passing in Chromium, Firefox and WebKit.
