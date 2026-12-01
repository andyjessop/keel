# TimeField implementation contract (revision 1, implemented)

Status: implemented under process revision 2 (no freeze gate). The coordinator approved P-1 (section 0). The family passes its spec in Chromium, Firefox and WebKit. This is local integration evidence: the test harness, not a deployed application. Nothing is pushed.

## 0. Shared change (P-1, approved)

Time-only display needs date-field to accept a time-only mode and a time carrier. The source hides date segments with `maxGranularity: 'hour'` (`useTimeFieldState.ts` L95) and writes the carrier from the time part (`useDateField.ts` L255). Date-field could not do either from outside: `createModel` always included the date segments, and the carrier was always an ISO date string.

Approved additive options on `DateFieldOptions` (default-off, documented in `docs/components/date-field.md` and in the date-field contract amendment):

- `maxGranularity?: 'hour'`, mirroring the source's prop (`useDateFieldState.ts` L177, L283 to L287). Threaded into `createModel` (`displaySegments`, `formatOptions`) and into the value-summary formatter.
- `formatValue?: (value) => string`, the carrier and form-value encoding, default `isoOf`. Validation reads the accepted value directly when it is set, because a time-only string cannot be parsed back.

Date-field's spec passes unmodified: 138 of 138 in Chromium, Firefox and WebKit.

## 1. Identity

- Tag `ui-time-field`. Owned part `TimeField` (`DateField.tsx` L232).
- Closest family: `date-field`. Dependencies: `date-field` (through P-1) and `form` (group mode, `attachField`, form contract section 3.2).
- Files: `src/behaviours/time-field/index.ts`, `src/elements/time-field.ts`, `tests/browser/time-field.spec.js`, `docs/components/time-field.md`, this contract, `docs/implementation/reports/time-field.json`.

## 2. Anatomy

Plain HTML, plain JavaScript (see `docs/components/time-field.md`). Parts: `label`, `input` (segments), `value` (hidden carrier, required), `description` and `error` (optional). The host renders the segments from `ui-view-change` and acknowledges with `refresh({ viewRevision })`.

## 3. Decisions

Each decision cites the pinned source (`aadf9e27`) or the brief.

- **D-T1 Placeholder.** Default `new Time()` (`useTimeFieldState.ts` L46). An explicit `null` gives today's midnight, as the source does (L67 to L69, `createPlaceholderDate`).
- **D-T2 Granularity.** `hour`, `minute` (default) or `second` (L94; `types.ts` L146 to L150). A runtime `TypeError` is a Keel addition (SD-T2).
- **D-T3 No date segments.** `maxGranularity: 'hour'` (L95, L283 to L287). Via P-1.
- **D-T4 Calendar.** Gregorian for display whatever the locale says (L97 to L98). The view reports `gregory`.
- **D-T5 Value kind (corrected).** The kind follows the current value, or the placeholder when there is no value (`v = value || placeholderValue`, L60 to L61). A zoned `defaultValue` also keeps the date (L62 to L63). Otherwise the committed value is a `Time` (L83 to L85). Kept on purpose: an empty field with a dated placeholder returns dated values.
- **D-T6 Internal date.** A plain `Time` gets today's date, local zone (`convertValue`, L108 to L120). Internal only, never in a public value, event, view or carrier.
- **D-T7 Min and max.** Converted with the current value's date when it is dated, else today (L71 to L72, L108 to L112). Zoned values compare by instant.
- **D-T8 Display options.** `hourCycle`, `hideTimeZone` (`types.ts` L151 to L152, no source default) and `shouldForceLeadingZeros` pass through.
- **D-T9 Form value (corrected).** The carrier is `toTime(value).toString()`, so `09:05:00`, with the zone and date dropped (`useDateField.ts` L255 writes `state.timeValue?.toString()`; `useTimeFieldState.ts` L74 to L77). Empty when null. The date-field carrier writes the ISO value; this field passes `formatValue` (P-1).
- **D-T10 Validation.** `validate` receives the committed value in its public kind (`useTimeFieldState.ts` L99 passes `value`). Date-field calls `validate` only for a committed value (`index.ts` L496). That is a difference from the source's `validate`, which also runs for an empty value (SD-T6; not verified in this pass, see E-4).
- **D-T11 validationBehavior (corrected).** The `TimeField` component defaults to `native` (`DateField.tsx` L236 to L237). The shared type documents `'aria'` (`inputs.d.ts` L33). This family follows the component.
- **D-T12 Locale.** The element's locale, read from `lang` (`DateField.tsx` L238; `src/internal/locale.ts` L11).
- **D-T13 Zone text.** A zoned value shows its zone unless `hideTimeZone`. A plain `Time` never does.
- **D-T14 Events.** Only the registered names: `ui-value-request` (cancelable), `ui-value-change`, `ui-input-request` (cancelable), `ui-view-change`. Their `value` is the public kind from D-T5, and `iso` is `value.toString()`. The commit reason for an edit is `input` (date-field `VALUE_RESOLVED`, index.ts L298), as the editor sends it.
- **D-T15 Messages.** Under-minimum and over-maximum messages come from date-field's `builtinErrors` with the time formatter (`model.ts` L408; `useDateFieldState.ts` L366 to L369). `isDateUnavailable` is not exposed.
- **D-T16 Hour wrap (settled).** Stepping an hour wraps inside 0 to 23 (or 1 to 12 in 12-hour) and does not change the date. `IncompleteDate.cycle` uses `cycleValue` with no carry (`IncompleteDate.ts` L190 to L215, L340 to L368), and `toValue` takes the day from the placeholder (L235 to L267). The zoned branch (L194 to L206) calls `ZonedDateTime.cycle`, which wraps within the day's absolute hours (`@internationalized/date` `manipulation.mjs` L262 to L300). Minute and second wrap at 59 and 0 the same way (L220 to L225). My earlier claim that the date changes was an inference, and it is withdrawn.
- **D-T17 Enter.** Enter in a segment does not submit (date-field A-3).
- **D-T18 Partial edits (settled).** An incomplete or invalid edit only sets a display override and leaves the committed value (`useDateFieldState.ts` L338 to L339). Only a full clear commits `null` (L309 to L315). A complete but invalid time, such as an impossible value, is constrained on blur (L326 to L336, `confirmPlaceholder` L422 to L436). Blur also commits the validation (`useDateField.ts` L110 to L115).
- **D-T19 Description.** The value summary says "selected time" for a time field (`useDateField.ts` L127 to L131). Date-field's summary picks its text from granularity, which is always time here (`index.ts` valueSummary).
- **D-T20 Owned lifecycle.** The wrapper is a `defineMachine` owner with `attached` and `stopped` states (conventions section 5). Its context holds the accepted public value, so conversions read what the user last saw.

## 4. API mapping

Members from `TimePickerProps` (`types.ts` L132 to L166) and the shared bases (`inputs.d.ts` L21 to L76 for `Validation`, `InputBase`, `ValueBase`; `inputs.d.ts` L109 for `HelpTextProps`; `labelable.d.ts` L19 for `LabelableProps`).

| Source member | Keel option | Attribute or event | Notes |
|---|---|---|---|
| `value` | `value` (controlled when not `undefined`) | none | Public kind (D-T5). |
| `defaultValue` | `defaultValue` | none | Reset baseline. |
| `onChange` | `ui-value-change`, and `onValueChange` | `ui-value-change` | Not after an options update. |
| `placeholderValue` | `placeholderValue` | none | D-T1. |
| `minValue`, `maxValue` | `minValue`, `maxValue` | none | D-T7. |
| `granularity` | `granularity` | `granularity` attribute | D-T2. |
| `hourCycle` | `hourCycle` | `hour-cycle` | D-T8. |
| `hideTimeZone` | `hideTimeZone` | `hide-time-zone` | D-T8. |
| `shouldForceLeadingZeros` | `shouldForceLeadingZeros` | `should-force-leading-zeros` | D-T8. |
| `locale` | `locale` | `locale` attribute, `lang` | D-T12. |
| `isDisabled` | `disabled` | `disabled` | Carrier disabled. |
| `isReadOnly` | `readOnly` | `readonly` | Keys ignored. |
| `isRequired` | `required` | `required` | Form family. |
| `isInvalid` | `invalid` | `invalid` | Shared state. |
| `validate` | `validate` | none | D-T10. |
| `validationBehavior` | `validationBehavior` | `validation-behavior` | D-T11. |
| `name` | `name` on the carrier | `name` | Native. |
| `label` | `label` part | `aria-labelledby` on the group | Form family. |
| `description`, `errorMessage` | `description` and `error` parts | `aria-describedby` by token | Form family (D-068). |
| `autoFocus` | `autoFocus` | none | Native focus. |
| `isDateUnavailable` | not exposed | none | Brief. |
| `render`, `className`, `style`, `slot`, `ref`, `children`, context | not applicable | none | React only; framework-only. |

## 5. State machines

Wrapper lifecycle (`src/behaviours/time-field/index.ts`, `lifecycle`):

| State | Event | Guard | Next | Effect |
|---|---|---|---|---|
| attached | OPTIONS | not stopped | attached | Editor `update` runs first; the context is set after it succeeds. |
| attached | CHANGED | not stopped | attached | `lastPublic` becomes the accepted public value. |
| attached | DESTROY | not stopped | stopped | Editor destroyed; owner stopped. |
| stopped | any | | stopped | Ignored. |

Editing belongs to date-field's machine, which this family does not fork. Validation of options (granularity, kinds, control mode) throws before any state changes. A controlled value cannot switch to uncontrolled, and the reverse is also refused.

## 6. Ownership

- The wrapper writes nothing of its own. `data-ui-root`, readiness and the segment attributes belong to date-field's controller, which restores them on destroy.
- Carrier `value`, `disabled`, `name`, `form`, segment `value`, `aria-*`, `tabindex` and `data-ui-state` are date-field's.
- The owned counted resources are the wrapper's owner (`machines`) and the date-field controller's, released on destroy (`expectReleased` runs after each case).

## 7. Acceptance matrix (31 cases, all passing)

Each title is the exact `test` title in `tests/browser/time-field.spec.js`. Engines: Chromium, Firefox and WebKit, one worker, port 43246. Result in each engine: 31 passed.

- TIME-FIELD-001 minute is the default granularity and shows hour, minute and day period only
- TIME-FIELD-001 hour and second granularities show their own segment lists
- TIME-FIELD-001 an unknown granularity throws a TypeError before any field is built
- TIME-FIELD-002 midnight and noon show 12 in the 12-hour cycle with AM and PM
- TIME-FIELD-002 stepping the hour wraps at the segment limit and the day period changes independently
- TIME-FIELD-002 stepping the minute wraps from 59 to 00 without carrying into the hour
- TIME-FIELD-003 a plain Time goes in and comes out as a Time
- TIME-FIELD-003 a CalendarDateTime keeps its date and returns a CalendarDateTime
- TIME-FIELD-003 a ZonedDateTime keeps its zone and the carrier holds only the clock time
- TIME-FIELD-004 a partial edit leaves the committed value unchanged and clearing every segment commits null
- TIME-FIELD-004 min and max flag an out-of-range committed value and accept one inside the limits
- TIME-FIELD-004 a required field with no value blocks native submission and shows the missing-value message
- TIME-FIELD-005 a locale change while focused re-renders the segments and keeps focus on the same segment
- TIME-FIELD-005 changing the hour cycle adds and removes the day period segment
- TIME-FIELD-006 read-only ignores keys and disabled disables the carrier
- TIME-FIELD-006 the carrier submits the time value through its form
- TIME-FIELD-006 a refused controlled request leaves the display and carrier unchanged, and form reset restores the default
- TIME-FIELD-007 the view listener receives a gregory-calendar descriptor for a Thai locale
- TIME-FIELD-007 a stale view acknowledgement is ignored after a newer locale change
- TIME-FIELD-008 complete native markup gives the group its label and the field readiness
- TIME-FIELD-008 a property assigned before the element is connected is applied on attachment
- TIME-FIELD-009 replacing the complete snapshot reverts an omitted granularity to its default
- TIME-FIELD-009 one user action produces exactly one input request, one value request and one value change
- TIME-FIELD-010 a refused then an accepted controlled request keep value, DOM and submission in agreement
- TIME-FIELD-010 an options update emits no value request and no value change
- TIME-FIELD-011 reconnecting the same element makes one change per key and no stale listener fires twice
- TIME-FIELD-011 a partial edit in progress is dropped when the same element reconnects
- TIME-FIELD-012 two instances keep values, IDs and events independent
- TIME-FIELD-012 destroy restores only controller-owned attributes and keeps the host's own
- TIME-FIELD-013 the same case sequence run twice leaves no residue after each replacement
- TIME-FIELD-013 a deterministic alternative order gives the same committed values

Total: 31 cases. Per requirement: 001 has 3, 002 has 3, 003 has 3, 004 has 3, 005 has 2, 006 has 3, 007 has 2, 008 has 2, 009 has 2, 010 has 2, 011 has 2, 012 has 2, 013 has 2.

## 8. Source differences, evidence gaps and notes

- **SD-T1 (closed by P-1).** Date-field showed date segments; the source hides them (`useTimeFieldState.ts` L95).
- **SD-T2.** Keel throws a `TypeError` for an unknown granularity at runtime. The source relies on types only.
- **SD-T3.** The view reports `gregory` for every locale (D-T4).
- **SD-T4.** React-only members are framework-only (section 4).
- **SD-T5.** Kept on purpose: the first commit's kind follows the placeholder or the default zone (D-T5).
- **SD-T6.** `validate` runs only for a committed value (date-field index.ts L496). The source's `validate` also receives an empty value (`useTimeFieldState.ts` L99). Not yet checked in a browser; the required case covers the native path only.
- **SD-T7.** Changing the controlled mode is refused with `TypeError`. The source's behaviour is not stated in the files read.
- **E-1 (closed).** `useDateFieldState.ts` and `IncompleteDate.ts` were read raw and in full.
- **E-2 (closed).** `inputs.d.ts` and `labelable.d.ts` were read in full.
- **E-3 (closed).** `useTimeField` is in `useDateField.ts` L248 to L257; it was read in full.
- **E-4 (open).** No React Aria time-field test files were read, so no source-test edge cases are in the matrix beyond the brief's.
- **E-5 (open).** The matrix runs against the harness, not a deployed application. No assistive technology (screen reader) run was made.
- **E-6 (open).** `ui-view-change` after a reconnect while a segment has a partial edit: the view getter briefly reports `null` in one earlier debug run. The case in the matrix does not assert it, and I did not reproduce it again.

## Orchestrator review (revision 1)

- P-1 approved and recorded as D-072 (additive, default-off date-field options).
- Accepted: corrected D-T5, D-T9, D-T16 and D-T18 as cited; SD-T6 (validation runs only for a committed value, as date-field does) and SD-T7 (a controlled-mode switch is refused with a TypeError, consistent with D-038).
- E-6 (a null view after reconnect with a typed digit, not reproduced) stays an evidence gap; the batch run will show whether it recurs.
