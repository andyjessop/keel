# DateField implementation contract

Status: **drafting (Phase A)**. This file is not `contract-ready`. The orchestrator must resolve the decisions in section 15 and freeze it before any implementation starts.

Family ID: `date-field`. Public name: DateField. Tag: `ui-date-field`. Owned parts: `DateField`, `DateInput`, `DateSegment`. Requirement IDs: `DATE-FIELD-001` to `DATE-FIELD-015` from the brief, plus newly resolved requirements `DATE-FIELD-101` upward (section 13).

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID and public name | `date-field`, DateField |
| Owned parts | `DateField` (root), `DateInput` (segment container), `DateSegment` (one editable segment) |
| Companion parts used but not owned | `label`, `description`, `error` (form family), `value-summary` (this family, optional, host-rendered text) |
| Contract revision and hash | Revision 0, drafting. Hash assigned at freeze. |
| Shared-rules hash | `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (from the assignment) |
| Browser-tests contract hash | `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions hash | `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief hash | `c9ab869eca9d4691ccb7e2fbecc42ba228ff1a25000b34f68edf67df9a0e719d` |
| Target base commit | `e5afc202a4df24a1eda476375ee42ec14eaec95e` (branch `comp/date-field`) |
| Pinned Adobe source | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source slice | `packages/design-system/docs/implementation/slices/date-field.json` (7 seed symbols, 74 records, 620 member fields) |
| Dependencies | `form` (frozen contract `contracts/form.md`), `text-field` (frozen contract `contracts/text-field.md`). This family consumes `form` for field composition, validation display, server errors and reset. It does not consume `text-field` at runtime, because a segment is not a text field: see section 15, issue C-2. |
| Shared capabilities used | `src/internal/date.ts` (`@internationalized/date` wrapper, D-007), `src/internal/locale.ts` (`localeOf`, `numberFormatter`, `numberParser`), `src/internal/controller.ts` (`lifetime`, `owned`, `part`, `optionalPart`, `generateId`, `setText`, `setValue`), `src/internal/machine.ts`, `src/internal/state.ts` (`projectTokens`, `projectExtension`), `src/internal/events.ts`, `src/internal/collection.ts` (`scanCollection`), `src/internal/navigation.ts` (`isEditingShortcut`, `isControlModifier`), `src/internal/field.ts` (`observeFormReset`, `projectFieldRelations`), `src/elements/base.ts` (`UiElement`, `register`), `src/behaviours/form` (`attachField` group mode) |
| Implementation level | Level 4, composite interaction, for the segmented editor. A plain `<input type="date">` or `<input type="datetime-local">` is level 1 for a single calendar date only; it is not the interactive surface here (section 3). |

Keel's implementation uses `@internationalized/date` 3.12.4 and `@internationalized/number` 3.6.9. Both are already declared in `packages/design-system/package.json` at lines 334 and 335. No new runtime dependency is required (section 15, issue C-5).

## 2. Source evidence and classification

The source behaviour was read from the pinned files, downloaded into the scratchpad from `raw.githubusercontent.com` at commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Each was read in full:

| Source file | Lines | Used for |
| --- | --- | --- |
| `packages/react-stately/src/datepicker/useDateFieldState.ts` | 559 | Value and display model, eager commit, blur constraint, segment arithmetic, granularity, hour cycle, validation result |
| `packages/react-stately/src/datepicker/IncompleteDate.ts` | 421 | Partial-date buffer: set, clear, cycle, validate, toValue, segment limits, 12/24-hour mapping |
| `packages/react-stately/src/datepicker/utils.ts` | 314 | Format options, placeholder value, default granularity and zone, built-in validation messages |
| `packages/react-stately/src/datepicker/placeholders.ts` | 114 | Year, month and day placeholder text per locale |
| `packages/react-stately/src/datepicker/types.ts` | 167 | Public prop types, `Granularity`, `MappedDateValue` |
| `packages/react-aria/src/datepicker/useDateField.ts` | 257 | Field group ARIA, hidden form input, focus-within commit, description, reset, validation |
| `packages/react-aria/src/datepicker/useDateSegment.ts` | 456 | Segment keyboard, typing, IME, labels, spin-button props, literal hiding |
| `packages/react-aria/src/spinbutton/useSpinButton.ts` | 327 | Arrow, page, Home and End mapping, `aria-value*` |
| `packages/react-aria/src/datepicker/useDisplayNames.ts` | 51 | Segment names through `Intl.DisplayNames` with a string fallback |
| `packages/react-aria-components/src/DateField.tsx` | 550 | Rendering: root group, `DateInput`, `DateSegment` props and data attributes |
| `packages/react-aria-components/src/HiddenDateInput.tsx` | 162 | Visually hidden native date input for autofill and submission |
| `packages/react-aria-components/src/Input.tsx` | (read) | Hidden input rendered by the `Input` context inside `DateInput` |
| `packages/react-aria/src/focus/FocusScope.tsx` | 1175 | `createFocusManager` focus-next and focus-previous behaviour (read the relevant functions only) |

The slice confirms the declared surface. `DateFieldProps` (RAC) has 29 own members and 77 inherited DOM or React members. `DateFieldProps` (stately) and `AriaDateFieldProps` add the shared date options. `DateFieldState` exposes 30 members. `DateSegmentProps` has 78 members, of which 8 are own. `DateInputProps` has 75 members, of which 2 are own. The declarations of `DateSegment` (stately) are `type`, `text`, `value`, `minValue`, `maxValue`, `isPlaceholder`, `placeholder` and `isEditable`.

Classification of the public source members, with the detailed mapping in section 5:

| Class | Members |
| --- | --- |
| `behaviour` | value channels, bounds, availability, placeholder, granularity, hour cycle, zone label, validation, focus, keyboard, typing, form value |
| `native-platform` | `name`, `form`, `disabled` and `readonly` as attributes, focus and key events, hover pseudo-classes, GlobalDOMAttributes |
| `host-rendering` | `children` of DateInput and DateSegment (the segment elements), `DateSegmentRenderProps` styling data, descriptions |
| `framework-integration` | `ref`, `render`, `slot`, `context` providers, `useContextProps`, `createCalendar` import, `RenderProps` |
| `appearance` | `className`, `style` functions, data-attribute class selectors, `react-aria-*` default class names |
| `compatibility` | `DateFieldState.validationState` (deprecated), `onChange` naming |
| `internal-extension` | `setSegment`, `increment`, `incrementPage` and similar state commands, `dateFormatter`, `getDateFormatter`, `formatValue` |

## 3. Decisions taken in this draft

These are my recommendations. Each one is listed again in section 15 with its alternative, so the orchestrator can accept or reject it.

**D-A. Each editable segment is a native text input.** The source renders each segment as a `contenteditable` `span` with `role="spinbutton"`. I recommend an `<input type="text">` with `role="spinbutton"` instead. The reasons:

1. A text input is a real form control. The form family's group mode (`attachField` with `group`) exists for exactly this case: several native controls with one validity carrier. A `contenteditable` span cannot be a validity carrier, so the form family could not focus it on a blocked submission.
2. Caret placement, selection, undo, IME composition and text editing shortcuts are native. The source collapses selections and restores `textContent` in `beforeinput` and `input` handlers to work around `contenteditable` behaviour. A text input does not need those workarounds.
3. `input type="text"` with an explicit `role="spinbutton"` is a combination that ARIA in HTML allows for text inputs. I have not confirmed every engine's accessibility tree for it. DATE-FIELD-010 must confirm the role, name and `aria-value*` exposure in all three engines, and if any engine rejects it, this decision is reopened.

The trade-off is that the source's DOM is different. Behaviour is the same. The difference is recorded as SD-1 in section 12.

**D-B. A partial or calendar-invalid buffer clears the committed value.** The source keeps the last complete value while a segment is partial. If the controller did the same, the form would submit a date the user has visibly cleared. Keel's policy is that the committed value follows the editor. When the buffer stops being committable, the controller requests `null` once (reason `incomplete`). A refusal reverts the buffer to the accepted value. This is recorded as SD-2.

**D-C. Enter submits the form.** The source's `contenteditable` segment does not submit a form when Enter is pressed. A text input does, through implicit submission. I recommend keeping the native behaviour and recording it as SD-4. Consumers who need Enter to do something else can call `preventDefault()` on their own `keydown` listener on the form.

**D-D. One hidden carrier submits one value.** The source renders two inputs that can carry the same `name`: the `Input` hidden input inside `DateInput`, and the visually hidden `HiddenDateInput`, which submits a local date-time without the zone. Keel renders exactly one `<input type="hidden" data-ui-part="value">` carrying `value.toString()`. This keeps the zone and avoids two entries under one name. Recorded as SD-5.

**D-E. The form validity carrier is the first enabled segment.** The form family's group mode puts custom validity and first-invalid focus on one native control. I recommend that control be the first enabled editable segment, not the hidden carrier, because a hidden input cannot be focused.

## 4. Public anatomy

### 4.1 Markup

The custom element is a light-DOM wrapper. The host owns the label, the description, the optional summary and the segment elements. The controller owns the attributes and form-related state listed in section 7.

```html
<ui-date-field default-value="2026-03-14" granularity="minute" locale="en-US">
  <span id="start-date-label" data-ui-part="label">Start date</span>
  <span id="start-date-description" data-ui-part="description">The day the contract starts.</span>
  <div data-ui-part="input">
    <!-- The host renders the segment inputs and literal separators from the view descriptor (4.3). -->
  </div>
  <span id="start-date-summary" data-ui-part="value-summary" hidden></span>
  <input type="hidden" data-ui-part="value" name="start-date">
  <span data-ui-part="error" hidden></span>
</ui-date-field>
```

| Part | Cardinality | Written by | Notes |
| --- | --- | --- | --- |
| `label` | optional, at most one | host | A `span` names the group through `aria-labelledby` written by the form family. A `<label>` element cannot name a group, so a span is the required form. |
| `description` | optional, at most one | host | The form family references it from the surface. |
| `input` | exactly one, required | host (children); controller (attributes) | The container. Its role is `group`. Its children are the host-rendered segments and literals. |
| `segment` | one per editable segment, host-rendered | host (`value`, `placeholder`); controller (attributes) | An `<input type="text">`. Carries `data-ui-key`. Keys are stable (section 4.3). |
| `literal` | host-rendered, zero or more | host | Separators and the bidirectional isolate characters. Always `aria-hidden="true"`. Never focusable, never an item. |
| `zone` | host-rendered, zero or one | host | The time-zone name, shown when the value is zoned and `hideTimeZone` is false. Read-only text, not an input. |
| `value` | exactly one, required | host (`name`, `form`); controller (`value`, `disabled`) | `<input type="hidden">`. The only form participant. |
| `value-summary` | optional, at most one | host (text from the view) | Carries the sentence "Selected date: …" when the view provides it. The controller adds its ID to `aria-describedby` with `life.tokens`. |
| `error` | optional, at most one | form family | Written by `attachField` (text and `hidden`). |

Missing or duplicate required parts (`input`, `value`) make the element report an error with `reportError` and stay `data-ui-ready="false"`. A duplicate `segment` key is an invalid view: the view owner refuses the acknowledgement and reports the error once. A nested component root (`[data-ui-root]` or any `ui-*`) inside the container is not searched for parts, following `owned()`.

### 4.2 Plain-JavaScript initialisation

Register the element once, then let the host render the view. The host must listen for `ui-view-change` before the element connects, because the first descriptor is dispatched after attachment.

```html
<script type="module">
  import '/build/elements/date-field.js';
  import '/build/elements/form.js';
</script>
```

```js
const field = document.querySelector('ui-date-field');
const container = field.querySelector('[data-ui-part="input"]');

field.addEventListener('ui-view-change', (event) => {
  const { view, revision } = event.detail;
  reconcileSegments(container, view);   // keyed reuse, see 4.3
  field.refresh({ viewRevision: revision });
});

field.options = {
  value: undefined,                       // undefined: uncontrolled, use defaultValue
  defaultValue: '2026-03-14T09:30',
  granularity: 'minute',
  minValue: '2020-01-01',
  maxValue: '2030-12-31',
  validationBehavior: 'native',
  required: true,
  onValueRequest: undefined,              // notifications are DOM events; see 11
};
```

The `field.options` assignment is a complete snapshot. Omitted fields revert to their defaults. A scalar attribute such as `granularity="minute"` is equivalent to the matching option, and the precedence rules of `UiElement` apply (explicit `.options`, then attribute, then default).

### 4.3 The view descriptor

The controller does not create segment elements. The host does. This follows the shared rule for dynamic views (shared rules section 3) and the calendar's precedent. After each change that alters what the user sees, the controller dispatches `ui-view-change` with `{view, revision, reason}`. The descriptor is read-only and deep-frozen. Every date is a Gregorian ISO string, while display numbers and names come from the display calendar.

```text
view = {
  locale:       string                      // resolved, e.g. 'en-US'
  direction:    'ltr' | 'rtl'
  calendar:     string                      // display calendar identifier, e.g. 'gregory', 'hebrew', 'japanese', 'buddhist'
  hourCycle:    'h11' | 'h12' | 'h23' | 'h24' | null   // null when the field has no time segments
  granularity:  'day' | 'hour' | 'minute' | 'second'
  valueKind:    'date' | 'dateTime' | 'zoned' | null    // kind of the committed value; null when empty
  timeZone:     string | null               // the zone of a zoned value, else null
  empty:        boolean                     // no committed value and no edit buffer
  complete:     boolean                     // the buffer, or the committed value, is a full valid date
  invalid:      boolean                     // the built-in or host validation displays an error
  valueSummary: string                      // e.g. 'Selected date: 14 March 2026'; '' when empty
  segments: [
    {
      key:           string   // stable: 'era' | 'year' | 'month' | 'day' | 'dayPeriod' | 'hour' | 'minute' | 'second' | 'timeZoneName' | 'literal-<n>'
      type:          'era' | 'year' | 'month' | 'day' | 'dayPeriod' | 'hour' | 'minute' | 'second' | 'timeZoneName' | 'literal'
      text:          string   // text to show (the formatted value, or the placeholder when isPlaceholder)
      value:         number | null   // numeric value for numeric and dayPeriod segments; null for placeholders
      minValue:      number | null   // present for editable numeric segments
      maxValue:      number | null
      isPlaceholder: boolean
      placeholder:   string   // placeholder text for this segment
      editable:      boolean  // true only for 'era' | 'year' | 'month' | 'day' | 'dayPeriod' | 'hour' | 'minute' | 'second'
      valueText:     string   // aria-valuetext, e.g. 'September – 9' for a month; '' for placeholders
      label:         string   // accessible segment name from Intl.DisplayNames or the fallback table
    }
  ]
}
```

Keys are type names, not array positions. The `literal-<n>` key uses the literal's index in the displayed order, which changes only when the granularity or the calendar changes. A host reuses the DOM node for a key in every revision. When a key disappears, the host removes its node. A reused node keeps focus.

The host renders the view like this. The keyed reconciliation is what keeps the focused input alive:

```js
function reconcileSegments(container, view) {
  const byKey = new Map(
    [...container.querySelectorAll('[data-ui-part="segment"], [data-ui-part="literal"], [data-ui-part="zone"]')]
      .map((node) => [node.dataset.uiKey, node]),
  );
  const next = view.segments.map((segment) => {
    let node = byKey.get(segment.key);
    if (segment.type === 'literal') {
      node ??= Object.assign(document.createElement('span'), { ariaHidden: 'true' });
      node.dataset.uiPart = 'literal';
      node.textContent = segment.text;
    } else if (segment.editable) {
      if (!node || node.localName !== 'input') {
        node = Object.assign(document.createElement('input'), { type: 'text' });
        node.dataset.uiPart = 'segment';
      }
      node.value = segment.isPlaceholder ? '' : segment.text;
      node.placeholder = segment.placeholder;
    } else {
      node ??= document.createElement('span');
      node.dataset.uiPart = 'zone';
      node.textContent = segment.text;
    }
    node.dataset.uiKey = segment.key;
    return node;
  });
  container.replaceChildren(...next);   // reuses existing nodes by identity; focused nodes survive
}
```

Two points about the host's side of the contract:

1. `replaceChildren` with the same node objects keeps their identity and their focus. A host that rebuilds nodes instead would lose focus. The example in this section depends on reusing nodes, so the shared-rule requirement that a controller "never create or replace host children" is preserved: the host, not the controller, does this.
2. The host writes `value` and `placeholder`. The controller never writes text or `value` on segment inputs. This keeps the rendered text a pure function of the descriptor.

### 4.4 Revision and acknowledgement

The view owner increments `revision` each time it publishes a descriptor. It is a positive integer per live owner and it never repeats for one root across attachments (the calendar's `highWater` rule). A publish supersedes any earlier revision that has not been acknowledged.

- `refresh({viewRevision: n})` acknowledges revision `n` only when `n` equals the current revision and every editable key in that descriptor is present exactly once under the container. Otherwise the acknowledgement is ignored. The ignored cases are a stale revision, a future revision, and a missing or duplicate key.
- A focus request raised by the controller (for example auto-advance after two digits) waits until the revision that describes the target is acknowledged. Only then does the controller focus the element. An obsolete revision never focuses a node.
- `refresh()` with no argument reconciles the controller's own bindings (segment list, attributes, `aria-*` relationships) and rereads the environment. It never acknowledges a pending descriptor.
- Invalid arguments throw `TypeError`: a non-object argument, a `viewRevision` that is not a positive integer.

## 5. API mapping

The table lists the source member, the Keel surface, the allowed values, the default, the update rule and the owner. "Attribute" entries are scalar and map to one option field each. Structured values are never attributes.

| Source member | Keel surface | Type and allowed values | Default | Initial, update and reset semantics | Owner and reflection | Requirements |
| --- | --- | --- | --- | --- | --- | --- |
| `value` (`T \| null`) | option `value`; no attribute | `DateValue`, ISO string, or `null`. Controlled iff `!== undefined` | `undefined` (uncontrolled) | Controlled: a change request does not commit; the host supplies the next value through `.options`. `null` is a controlled empty value. Changing controlled to uncontrolled (or back) during an attachment is refused with `TypeError`. | Host; the controller reflects it into the carrier and the segments | 001, 002, 012 |
| `defaultValue` | option `defaultValue`; attribute `default-value` (ISO, no structured form) | `DateValue`, ISO, `null` | `null` | Uncontrolled initial value and the native reset baseline. Ignored while controlled. | Controller (uncontrolled accepted value) | 002, 009 |
| `minValue` | option `minValue`; attribute `min-value` (ISO) | `DateValue`, ISO, or `null` | `null` | Replaced by each snapshot. A committed value outside the bounds is **accepted but invalid** (source parity, not clamped). | Controller validity | 006 |
| `maxValue` | option `maxValue`; attribute `max-value` (ISO) | as `minValue` | `null` | As `minValue` | Controller validity | 006 |
| `isDateUnavailable` | option `isDateUnavailable(date)` | function returning boolean | none | Replaced by each snapshot; a stale predicate disappears at once. Unavailable committed values are accepted and invalid. | Controller validity | 006 |
| `placeholderValue` | option `placeholderValue`; no attribute | `DateValue`, ISO, or `null` | `null` (then today, in the value's zone or the browser's) | Decides the editing structure (kind and granularity) when no value is set, and the defaults for unset segments. Never committed. | Controller | 004, 005 |
| `granularity` | option `granularity`; attribute `granularity` | `'day' \| 'hour' \| 'minute' \| 'second'` | `'day'`, or `'minute'` when the value (or placeholder) has a time | Must exist in the value kind. An unsupported granularity, such as `'second'` for a `CalendarDate`, throws `TypeError` before any state changes (the source throws `Error`). | Controller | 004 |
| `hourCycle` | option `hourCycle`; attribute `hour-cycle` | `12 \| 24` | the locale's cycle | Display only. Changing it reconciles the buffer (007). | Controller | 004 |
| `hideTimeZone` | option `hideTimeZone`; attribute `hide-time-zone` (presence) | boolean | `false` | Hides the `zone` text only. The zone stays in the value and in the carrier. | Controller | 006 |
| `shouldForceLeadingZeros` | option `shouldForceLeadingZeros`; attribute `should-force-leading-zeros` (presence) | boolean | `false` | Display of day, month and hour with two digits. Typing accepts one digit at a time as in the source. | Controller | 004 |
| `isDisabled` | option `disabled`; attribute `disabled` (presence) | boolean | `false` | Sets native `disabled` on every segment and on the carrier, so the carrier is not submitted. A disabled field is not focusable. | Controller (owned attribute, conditional restore) | 009 |
| `isReadOnly` | option `readOnly`; attribute `readonly` (presence) | boolean | `false` | Sets native `readonly` on every editable segment. Readonly segments stay focusable and inspectable and refuse every edit. Submitted normally. | Controller | 009 |
| `isRequired` | option `required`; attribute `required` (presence) | boolean | `false` | Native mode: sets native `required` on every editable segment, so an empty segment blocks submission. Aria mode: sets `aria-required="true"` on every editable segment and never blocks. | Controller | 009 |
| `isInvalid` | option `invalid`; attribute `invalid` (presence) | boolean or `undefined` (`undefined` is uncontrolled) | `undefined` | Host-controlled invalid. Passed to the form family as `fields[name].invalid`. | Host; reflected through the form family | 009 |
| `validate` | option `validate(value)` | `(value: DateValue \| null) => string \| string[] \| true \| null \| undefined` | none | Called with the committed value only, never with a partial buffer. Its messages are shown through the form family. Synchronous only. | Controller (via form family) | 009 |
| `validationBehavior` | option `validationBehavior`; attribute `validation-behavior` | `'native' \| 'aria'` | the form's behaviour, else `'native'` | Chooses native custom validity (group carrier) or aria display. | Form family | 009 |
| `name` | none on the element; host-authored `name` on the carrier | string | none | The element never writes it. It is the submitted name of the carrier. | Host | 002, 009 |
| `form` | none on the element; host-authored `form` on the carrier | form ID | none | Associates the carrier with a form outside its ancestry. | Host | 009 |
| `autoComplete` | host-authored `autocomplete` on the carrier | string | none | Passed through only. A hidden input cannot be autofilled, so no autofill is promised. Recorded as SD-7. | Host | (none; SD-7) |
| `autoFocus` | option `autoFocus` | boolean | `false` | When true, the first editable segment is focused once, after the first acknowledged view. Not written as an attribute. | Controller | 010 |
| `onChange(value)` | DOM events `ui-value-request` (cancelable) and `ui-value-change` (notification); direct attachment callbacks `onValueRequest`, `onValueChange` | section 11 | none | `ui-value-change` only after an accepted uncontrolled commit. Never for `update()`. | Controller | 001, 012 |
| `onInputChange`-equivalent (the source has no request for the buffer) | DOM event `ui-input-request` (cancelable); direct callback `onInputRequest` | section 11 | none | One request per user edit of the buffer. A cancelled buffer request leaves the buffer unchanged (D-044, SD-8). | Controller | 003, 007 |
| `label`, `description`, `errorMessage` (`ReactNode`) | host parts `label`, `description`, `error` | host text | none | The host writes the label and description. The form family writes the error. | Host; form family | 009, 010 |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` (`AriaLabelingProps`) | host-authored attributes on the `input` container | string | none | The container's own attributes. The controller adds its owned tokens with `life.tokens`. | Host, controller (tokens) | 010, 014 |
| `id` | host-authored attribute on the root | string | generated when absent | The root's own ID, not written by the controller. | Host | 014 |
| `name`, `form`, `dir`, `lang`, `hidden`, `inert`, `translate` (`DOMProps`, `GlobalDOMAttributes`) | native attributes on the root or carrier | native | native | Not written by the controller (`dir` on numeric segments is written, see section 7). | Host | (native) |
| `onFocus`, `onBlur`, `onFocusChange` | native `focusin`/`focusout` observed by the controller to derive focus within; no event is added | none | none | `focusin` and `focusout` are observed inside the root only. | Controller, native | 003, 013 |
| `onKeyDown`, `onKeyUp` | native `keydown`/`keyup` on the root (bubbling) | native | none | Not intercepted by the field except the keys in section 8. | Native | 003 |
| `onHoverStart`, `onHoverEnd`, `onHoverChange` (segment) | native `pointerenter`/`pointerleave`; `:hover` | native | none | Not an event on the element. | Native | (none; appearance) |
| `isFocused`, `isFocusVisible`, `isHovered`, `isFocusWithin` (render props) | `:focus`, `:focus-visible`, `:hover`, `:focus-within` | pseudo-classes | none | Browser state, never a projected attribute. | Browser | (none) |
| `state.isInvalid`, `isDisabled`, `isReadOnly` (render props) | `data-ui-state` tokens `invalid`, `disabled`, `readonly` on the root | tokens | none | Projections (section 10). | Controller | 009 |
| `isRequired` (render prop) | native `required` on segments and `aria-required` (section 7); no token | native | none | `:required` is the readout. | Controller | 009 |
| `data-placeholder`, `data-type`, `data-invalid` (segment render data) | `data-ui-placeholder="true"`, `data-ui-segment="<type>"`, `data-ui-state="invalid"` on the segment | proposed extensions, C-1 | none | Section 10. | Controller | 003, 010 |
| `DateFieldState.value` | readout `field.value` (accepted `DateValue \| null`) | readonly | `null` | Live, reflects accepted state only. | Controller | 002 |
| `DateFieldState.defaultValue` | readout `field.defaultValue` | readonly | as option | Reflects the option. | Controller | 009 |
| `DateFieldState.dateValue` (`Date`) | not exposed | none | none | Consumers can call `value.toDate(zone)`. Framework-only convenience. | Framework | (none) |
| `DateFieldState.calendar` | readout `view.calendar` (identifier) | string | derived | Identifier only, through the descriptor. | Controller | 005 |
| `DateFieldState.segments` | the descriptor `view.segments` | section 4.3 | none | Through `ui-view-change` only. | Controller | 001 |
| `DateFieldState.dateFormatter`, `getDateFormatter`, `formatValue` | not exposed | none | none | Internal. The view carries the formatted text. | Internal | (none) |
| `DateFieldState.validationState` (deprecated) | not exposed | none | none | `invalid` projection covers it. Compatibility-only in the source. | Classified `compatibility` | (none) |
| `DateFieldState.validation`, `displayValidation`, `realtimeValidation` | `field.validation()` (form family's handle) | `{isInvalid, validationErrors, validationDetails}` | derived | Read through the form family. | Form family | 009 |
| `DateFieldState.setValue`, `setSegment`, `increment`, `decrement`, `incrementPage`, `decrementPage`, `incrementToMax`, `decrementToMin`, `clearSegment`, `confirmPlaceholder` | not exposed as commands (user input only). Changes go through `options.value` (controlled) or through the keyboard. | none | none | Internal arithmetic. A host that needs to change the value sets `options.value` (controlled) or `defaultValue` plus `reset`. A later version may add `propose(value)` with the text-field semantics. | Internal | 003, 012 |
| `DateInput` `children(segment)` | the host renders the descriptor (4.3) | host | none | The host owns every segment and literal element. | Host | 001, 010 |
| `DateSegment` `segment` | a descriptor entry in `view.segments` | section 4.3 | none | Stable `key`; `type`, `text`, `value`, `min`, `max`, `isPlaceholder`, `placeholder`, `editable`. | Host (render), controller (attributes) | 001, 003 |
| `DateSegment` `render`, `className`, `style`, `children` (render props) | host markup | host | none | Appearance and framework: `className`, `style` and the render-prop `children` are classified `appearance`, and `render` is `framework-integration`. Not implemented. | Host | (none; appearance) |
| `ref` (`RefAttributes`) | `field` (element) reference; `container` via `querySelector` | DOM reference | none | Framework integration. | Framework | (none) |
| `slot` | host attribute | string | none | React slot, not implemented. | Framework | (none) |
| `createCalendar` (inside `useDateFieldState`) | option `createCalendar(identifier)` | function returning an `@internationalized/date` `Calendar` | `createCalendar` from `@internationalized/date` | Replaced by each snapshot. An invalid calendar identifier throws. | Controller | 005 |
| `locale` (from `I18nProvider`) | option `locale`; attribute `locale` (BCP 47 tag); otherwise `localeOf(root)` | string | nearest `lang`, else the document's, else the browser's | An invalid tag throws `TypeError`. | Controller | 005, 007 |
| `timeZone` (inferred from the value or placeholder) | option `timeZone`; attribute `time-zone` (IANA zone) | string or `undefined` | the value's zone, else the placeholder's zone, else `'UTC'` for formatting (source) | An invalid zone throws `TypeError`. Affects formatting and placeholder creation only, not a committed zoned value's zone. | Controller | 006 |

Excluded from the public promise, with reasons:

- `TimeField`, `TimeFieldProps`, `useTimeFieldState`: a separate family. The time-only segments share the arithmetic in this contract (section 9), but no `ui-time-field` is part of this family.
- `DateFieldRenderProps`, `DateSegmentRenderProps`, `DateInputRenderProps`: React render-prop types. Their data is delivered through the descriptor and the data attributes in section 10.
- `DateSegment.type` `'literal' \| 'timeZoneName'` and `'dayPeriod'`: included as descriptor types (section 4.3).

Invalid and nullable inputs:

| Input | Behaviour |
| --- | --- |
| `value` is a string that does not parse as ISO date, date-time or zoned date-time | `TypeError`, nothing changes. The element reports and stays unready (on update, it restores the last accepted snapshot and throws to the setter, decision D-038). |
| `value` is a `CalendarDate` but `granularity` is `'second'` | `TypeError` (kind does not support the granularity). |
| `minValue` later than `maxValue` | `TypeError`. |
| `granularity`, `hourCycle` outside their sets | `TypeError`. |
| `defaultValue` supplied together with a controlled `value` | Allowed; `defaultValue` is only the reset baseline and is ignored for accepted state. |
| `null` for `minValue`, `maxValue`, `placeholderValue`, `isDateUnavailable` (function) | `null` clears a bound. `isDateUnavailable: null` is treated as absent. |
| `validate` not a function | `TypeError`. |

## 6. Value channels and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| **Committed value** (`DateValue \| null`) | option `value`; controlled iff `!== undefined` | `defaultValue` (initial), then the accepted value thereafter | `ui-value-request`, cancelable, detail `{value, iso, reason, originalEvent?}` | Controlled: the host's next `.options` supplies it, synchronously or later. Uncontrolled: committed when not cancelled, then `ui-value-change`. | Native form reset: controlled, `ui-value-request` with reason `reset` proposing `defaultValue`; uncontrolled, the accepted value becomes `defaultValue` and `ui-value-change` follows with reason `reset`. | The carrier's `value` is `value.toString()` of the accepted value, or `''` for `null`. |
| **Edit buffer** (partial or candidate date, internal) | none | none | `ui-input-request`, cancelable, detail `{value, iso, segment, reason, originalEvent?}`, one per user edit of a segment | Accepted: the buffer is replaced. The committed value is handled as section 9.4. | Cleared by reset and by any accepted host change of the committed value. | Not submitted. Its effect is `''` in the carrier when non-committable (section 9.4). |
| **Active segment and typing accumulator** | none | none | none | none | Cleared by focus-in and by any step or clear. | Not submitted. |
| **Focus within** | none | none | none (native `focusin`/`focusout`) | none | none | Not submitted. Drives `touched`. |

Notes on the channel definitions:

- The buffer and the committed value are separate owners, as the shared rules require for "edit text versus committed value". A user typing into a segment changes the buffer. Only a complete and valid buffer, or a policy-driven null, changes the committed value.
- `iso` is always `value.toString()`. For a `CalendarDate` that is `2026-03-14`. For a `CalendarDateTime` it is `2026-03-14T09:30:00`. For a `ZonedDateTime` it is `2026-03-14T09:30:00+00:00[Europe/London]`. `toString()` writes the Gregorian ISO form whatever the display calendar, so a Hebrew or Japanese display does not change the submitted string. I checked these forms against the installed `@internationalized/date` package during drafting.

### 6.1 FormData encodings

| Case | Carrier attributes | `FormData` entry | Notes |
| --- | --- | --- | --- |
| Named, enabled, date-only value | `name="start-date"`, `value="2026-03-14"` | `start-date=2026-03-14` | The carrier is a hidden input, so its value is the one submitted. |
| Named, enabled, date-time value | as above | `start-date=2026-03-14T09:30:00` | Seconds are always written, as the library writes them. |
| Named, enabled, zoned value | as above | `start-date=2026-03-14T09:30:00+00:00[Europe/London]` | The zone is kept. `hideTimeZone` does not change the entry. |
| Named, enabled, empty | `value=""` | `start-date=` | An entry is present with an empty string, which is the source's behaviour for an empty hidden input. |
| Named, enabled, partial buffer, not required | `value=""` (policy, section 9.4) | `start-date=` | A partial date submits empty and is not invalid unless the field is required (see 6.2). |
| Named, disabled | `disabled` | no entry | Disabled controls are excluded by the platform. |
| Named, readonly | carrier unaffected | entry present with the accepted value | Readonly does not exclude submission. |
| Unnamed | no `name` | no entry | The controller never writes `name`. |
| `form="other-form"` | host-authored `form` | entry in `other-form` | Association is native. |
| Server error by name | the form family's `validationErrors` keyed by `name` | no entry changes | Errors are display-only. A committed edit clears the name's error (form family rule). |

### 6.2 Validity, required and blocking

- **Native mode, not required.** A partial or calendar-invalid buffer does not block submission and submits `''`. Built-in range and unavailable messages become custom validity on the first enabled segment through the form family, so they do block submission. This matches the native date input's behaviour for an out-of-range value.
- **Native mode, required.** Every editable segment carries native `required`. An empty segment blocks submission and the browser focuses it. A partial date also blocks, because a segment is empty.
- **Aria mode.** No native `required` and no custom validity from this family's own messages are used for blocking. Messages display immediately through the form family, and submission is never blocked. Native constraints on the segments are removed in aria mode.

## 7. DOM ownership and restore rules

| Element | Host-owned fields | Controller-owned fields | Native authority | Restore rule on destroy or disconnect |
| --- | --- | --- | --- | --- |
| Root `ui-date-field` | `id`, `dir`, `lang`, `hidden`, `inert`, `translate`, `data-*` other than the projections | `data-ui-root="date-field"` (lifetime), `data-ui-ready` (base), `data-ui-state` tokens (section 10) | `disabled` and `readonly` are read by the controller from the options, not from native attributes on the root | Tokens removed with the lifetime and the merged original restored (`projectTokens`). `data-ui-ready` is written by the base. |
| `input` container | its children (segments, literals, zone), `aria-label`, `aria-labelledby` and `aria-describedby` written by the host | `role="group"` only when absent (restored conditionally), owned `aria-labelledby`/`aria-describedby`/`aria-invalid`/`aria-disabled` tokens written by the form family through `attachField` | Role from the host, then the controller | The form family restores its tokens. The controller removes `role` only if it wrote it and the attribute is unchanged. |
| `segment` input | `value` and `placeholder` (from the view), `data-ui-key`, `data-ui-part="segment"`, `id` (optional, host) | `role="spinbutton"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-valuetext`, `aria-label`, `aria-labelledby` tokens (`life.tokens`), `aria-describedby` tokens (first editable, or all when invalid), `aria-invalid`, `aria-required`, `disabled`, `readonly`, `required` (native mode), `inputmode="numeric"` (numeric types only), `enterkeyhint="next"`, `autocomplete="off"`, `spellcheck="false"`, `dir="ltr"` (numeric types in RTL), `data-ui-segment`, `data-ui-placeholder`, `data-ui-state` tokens, and a generated `id` when the host supplied none (`generateId`, `life.attr`, removed on destroy) | Native text editing, caret and IME inside the input | Every attribute restored conditionally (`life.attr`, `life.tokens`, `restoreAttrs`). A host write after the controller's write is kept. Generated `id` removed. |
| `literal` and `zone` | all of their content, `aria-hidden` on literals | none | none | Not controller-owned. Left exactly as the host rendered them. |
| `value` carrier | `name`, `form`, `autocomplete`, `data-ui-part`, anything the host added | `value` (only when it differs, `setValue`), `disabled` (only while the field is disabled, restored conditionally) | Submission: the platform | `disabled` restored; `value` left as the browser's form reset decides. |
| `value-summary` | its text (from the view) | `id` referenced from the container's `aria-describedby` through `life.tokens` | none | Token removed; text left to the host. |
| `label`, `description` | all of it | the form family references their IDs; `generateId` is not used (the host supplies them) | none | Form family restores. |

**Style ownership.** The controller writes no inline style properties. The source's `unicode-bidi: isolate` on the field group is not reproduced: the literal isolate characters in the descriptor provide the same bidirectional separation. `styleOwnership: []` in the spec. `dir="ltr"` on numeric segments is an attribute, not a style.

**ARIA relationships.**

- The container is a `group`, named by the label (the form family writes `aria-labelledby`). The group's description reference comes from the form family and, when present, the `value-summary` (controller, `life.tokens`).
- Each segment is a `spinbutton` (the source's role). Its accessible name is its segment label, from the view (`label`), followed by the field's label through `aria-labelledby` on the segment. The effective name is "label of the segment, then the field's label", as the source computes it.
- `aria-valuenow`, `aria-valuemin` and `aria-valuemax` are written only for an editable numeric segment that is not a placeholder. `aria-valuetext` is written when `valueText` is non-empty. Placeholder segments have no numeric value.
- Literal separators are hidden from assistive technology by `aria-hidden`.
- Error text is referenced from the form family's surface, and from every segment when the field is invalid (source: `aria-describedby` on all segments while invalid).

**Focus model.**

- Every editable segment that is not disabled is in the sequential focus order through native tabbing. There is no roving tabindex, so Tab and Shift+Tab move between segments in document order. Literals and the zone text are never focusable.
- Readonly segments are focusable. Disabled segments are not.
- Focus after a programmatic move (auto-advance, backspace on a placeholder, the label click, `autoFocus`, `focus()`) is applied only after the revision describing the target is acknowledged (section 4.4).
- A focused segment removed by the host: the controller focuses the previous editable segment, or the next one if there is none, after the next acknowledgement. This is the source's rule, applied after the host's reconciliation.
- A pointer press on a segment is native. The label click focuses the first enabled editable segment.

## 8. Keyboard and input

The segment handles these keys. Anything else is native (caret movement, selection, clipboard, Enter, Tab).

| Key or input | Condition | Action |
| --- | --- | --- |
| `0`–`9` (`beforeinput` with `data`) | numeric segment, not readonly, not disabled | Typing rule (section 9.2). The `beforeinput` default is prevented. |
| `ArrowUp` | editable segment | Increment (wraps at the limits, section 9.3). |
| `ArrowDown` | editable segment | Decrement. |
| `PageUp` / `PageDown` | editable segment | Page increment/decrement by 5 years, 2 months, 7 days, 2 hours, 15 minutes or 15 seconds (source `PAGE_STEP`). |
| `Home` / `End` | editable segment | Set to the minimum / maximum (12 o'clock for 12-hour `hour`, as the source does). |
| `Backspace` / `Delete` (`deleteContentBackward`, `deleteContentForward`) | editable segment | Remove the last digit (section 9.2). If the segment is a placeholder, focus the previous editable segment. |
| `a`, `p` (and the locale's AM and PM markers) | `dayPeriod` segment | Set AM or PM by prefix match against the locale's markers. A match focuses the next segment. |
| First letters of era names | `era` segment with more than one era | Select the first era whose formatted name begins with the typed text, after the common prefix is removed (source rule). |
| Ctrl, Meta or Alt with a key | any | Not intercepted. Native editing shortcuts (select all, copy, cut, paste, undo, redo) work. The field does not handle paste. |
| `Tab`, `Shift+Tab` | any | Native sequential focus. |
| `Enter` | any | Native implicit form submission (decision D-C, SD-4). |
| IME composition (`insertCompositionText`) | editable segment | The composition cannot be cancelled. The controller restores the input's previous value in the `input` event and accepts a resolved composition only when it is an AM or PM marker, as the source does (SD-9). |
| Paste (`insertFromPaste`) | any | Not handled. The `beforeinput` default is prevented so an unsupported paste does not corrupt the segment. |

Left and Right arrows move the caret inside the segment, as in the source. They do not move focus between segments.

## 9. Editing algorithm

This section records the rules the controller ports from the source. The spec asserts each rule through the cases in section 13.

### 9.1 The buffer and the committed value

The **committed value** is the last accepted `DateValue` or `null`. The **buffer** is an `IncompleteDate`-equivalent record with one field for each segment type. It holds the display state while the user edits. Its fields are `era`, `year`, `month`, `day`, `hour` (in the display cycle), `dayPeriod`, `minute`, `second`, `millisecond` and `offset`. Unset fields are `null`.

The buffer is `null` when the display equals the committed value. Each time the user edits, the controller builds a candidate buffer from the current one and applies the rules below.

A candidate is **complete** when every segment in the granularity's list is set. A complete candidate is **committable** when, after conversion to a `DateValue` with the placeholder's unset fields filled in, every displayed field still matches the candidate. A candidate such as 30 February is therefore complete but not committable.

### 9.2 Typing

For a numeric segment with maximum `max` and typed text `key`:

1. Append the digit to the accumulator for the segment (`enteredKeys`). If the accumulator is not a valid partial number, ignore the keystroke.
2. Parse the accumulator. If the number is greater than `max`, use the single typed digit instead.
3. Set the candidate field to that number (`set(type, value, placeholder)`).
4. Advance focus to the next editable segment, after acknowledgement, when either the number times ten exceeds `max` (the next digit could not extend it), or the accumulator's length reaches the length of `max`. Otherwise keep the accumulator for the next digit.

Typing `1` then `3` into a month shows `3` (`13` exceeds 12, so the second key replaces the first). Typing `0` then `2` into a month shows `02` and advances, because `02` reaches two digits.

For Backspace or Delete on a numeric segment with text `text`:

1. If `text` equals the segment's placeholder, focus the previous editable segment, and do nothing else.
2. Otherwise remove the last character. If the remainder is empty or parses to zero, clear the segment (`clear(type)`). Otherwise set the parsed remainder.
3. Set the accumulator to the remainder.

`dayPeriod` and `era` clear on Backspace and Delete.

### 9.3 Steps (arrows, page, home, end)

- `increment` and `decrement` add or subtract one. The result wraps: 12 plus one is 1, and 1 minus one is 12 for a month. For an unset field, the first step sets it to the placeholder's value for that field, as the source's `cycle` does. An unset `hour` takes the placeholder's hour and day period.
- `year` steps are rounded to a whole unit using the calendar's `cycle` with `round: true`. This matches the source's `CalendarDate.cycle`, so an era boundary between 1 BC and 1 AD is crossed correctly.
- `hour` stepping on a zoned value uses `ZonedDateTime.cycle('hour')` so a daylight-saving fall-back hour is handled by the date model. On a non-zoned value it wraps within the cycle's limits.
- `minute` and `second` round to the nearest step of one (the source's `round` option).
- `to-min` and `to-max` set the field to its limit. For `hour` in a 12-hour cycle the limits are 12 and 11, as the source uses.
- Each step is a single candidate and follows section 9.4 like any other edit.

### 9.4 Committing: the policy for committable, partial and refused candidates

Let `A` be the accepted value and `B` the candidate buffer after the user's edit.

1. **The edit is proposed.** Emit `ui-input-request` (cancelable) with the proposed buffer. If it is cancelled, the buffer does not change. A cancelled request is a rejected keystroke; the typed digit is discarded and the segment shows its previous text.
2. **Committable and different.** If `B` is committable and its value differs from `A`, emit `ui-value-request` with reason equal to the edit's reason (`input`, `increment`, `decrement`, `page`, `clear`, `home`, `end`). If it is accepted (not cancelled, and in controlled mode the host has supplied the value before the handler returns), the committed value becomes `B`'s value and the buffer is cleared. A refused request reverts the buffer to `A`, as section 9.5 describes.
3. **Committable and equal to A.** The buffer is cleared and no value request is emitted.
4. **Not committable, and `A` is not null.** The buffer keeps the candidate for display. The controller emits one `ui-value-request` with value `null` and reason `incomplete`. If it is accepted, `A` becomes `null`. If it is refused, the buffer reverts to `A` (section 9.5). This is policy D-B. The carrier shows `''` while the buffer is non-committable and `A` is `null`.
5. **Not committable, and `A` is null.** The buffer keeps the candidate. No value request is emitted. The carrier stays `''`.
6. **Blur (focus leaves the root).** If `B` is complete but not committable, the source's constraint applies: the buffer's fields are clamped by `toValue(placeholder)` (for example 30 February becomes 28 February or 29 February). The result is requested with reason `blur`. A partial buffer stays as it is, because the source keeps placeholders visible after blur. The `touched` projection becomes `true`.
7. **Host update during a request.** An `options` update with a changed accepted value supersedes the pending request: the buffer is discarded, the request's outcome is ignored, and the accepted value from the host is used. This is the replacement rule of the shared protocol.

The carrier value follows the accepted value and the buffer together: `''` when the buffer is non-committable or the accepted value is `null`; otherwise `A.toString()`.

### 9.5 Refusal

- **Uncontrolled.** A cancelled request (`preventDefault()` on `ui-value-request` or `onValueRequest` returning `false`) leaves the accepted value unchanged. The buffer reverts to the accepted value, and the segments show it.
- **Controlled.** The controller does not commit optimistically. If the host has not supplied a new accepted value by the time the request handler returns, the buffer reverts to the accepted value. If the host supplies a value, that value is used. A refusal therefore reverts, and a synchronous acceptance commits the host's value, as the shared rules require.

### 9.6 Validation display

- Built-in messages: a committed value below `minValue` shows "Value must be {minValue} or later." (rangeUnderflow). A value above `maxValue` shows "Value must be {maxValue} or earlier." (rangeOverflow). An unavailable date shows "Selected date unavailable." (unavailableDate). The English text is the source's. Other locales come from the ported table (section 15, issue C-4).
- Validity is a pure function of the effective ISO value and the options. It does not depend on the buffer beyond its effect on that value (section 15, issue C-3 explains why).
- The `validate` function receives the committed value only and is called again whenever the effective ISO value or the function changes.

## 10. Public projections

The controller writes these attributes. Each is read-only to consumers and is derived from accepted state and native observations, never a command.

| Subject | Projection | Meaning | Source of truth | Native or semantic counterpart |
| --- | --- | --- | --- | --- |
| Root | `data-ui-ready="true"` or `"false"` | Attached with its required parts and at least one view published. Written by the base. | Base lifecycle | none |
| Root | `data-ui-state` token `disabled` | The field is disabled | option `disabled` | `disabled` on every segment and the carrier |
| Root | `data-ui-state` token `readonly` | The field is readonly | option `readOnly` | `readonly` on every editable segment |
| Root | `data-ui-state` token `invalid` | The field displays an error (built-in, `validate`, host `invalid`, or server error) | form family result, reflected | `aria-invalid` on each segment, group `aria-invalid` through the form family |
| Root | `data-ui-state` token `empty` | No committed value and no buffer | `view.empty` | none. A numeric zero is not empty. |
| Root | `data-ui-state` token `dirty` | The accepted value differs from `defaultValue` | comparison with the baseline | none |
| Root | `data-ui-state` token `touched` | The user edited the field and then left it | focus events plus an edit | none |
| Segment | `data-ui-segment="era \| year \| month \| day \| dayPeriod \| hour \| minute \| second"` (proposed extension, C-1) | The segment's type | `view.segments[].type` | the `type` render-prop data |
| Segment | `data-ui-placeholder="true"` (proposed extension, C-1) | The segment shows its placeholder | `isPlaceholder` | the `data-placeholder` data attribute in the source |
| Segment | `data-ui-state` token `disabled`, `readonly`, `invalid` | As the root, on the segment subject | root state | native attributes plus `aria-invalid` |
| Segment | `aria-invalid="true"` | Invalid while the field is invalid | form result | owned |
| Container | `role="group"` | The group of segments | controller or host | native group |

Not projected:

- `data-ui-activity` and `data-ui-result`. The family runs no asynchronous operation of its own: there is no host-loaded data, and a value request resolves synchronously. A future asynchronous validator would need its own contract revision. Recorded as N/A in section 13.
- `data-ui-trigger`, `data-ui-placement` and other overlay attributes, because no overlay exists in this family. The date picker (a later family) sets `data-ui-trigger="date-picker"` on its own popup.
- `required` as a token. `:required` on each segment is the readout, since the common vocabulary has no `required` token.
- `hover`, `focus` and `focus-visible` tokens. Browser pseudo-classes cover them.

Registration: the attributes `data-ui-segment` and `data-ui-placeholder` are not in `STATE_EXTENSIONS` today. They enter the registry before implementation (section 15, issue C-1).

## 11. Events

All events bubble and are composed. Only registered names are used (`UI_EVENTS` in `src/internal/events.ts`). No new event names are required (section 15, issue C-1 covers the state attributes only).

| Event | Cancelable | Detail | When | Order |
| --- | --- | --- | --- | --- |
| `ui-input-request` | yes | `{value, iso, segment: {key, type}, reason, originalEvent?}` where `value` is the proposed `DateValue` or `null` when not committable, and `iso` is its string or `''` | Once per user edit of a segment, before it is applied | First |
| `ui-value-request` | yes | `{value, iso, reason, originalEvent?}` where `value` is `DateValue \| null` and `reason` is one of `input`, `increment`, `decrement`, `page`, `home`, `end`, `clear`, `incomplete`, `blur`, `reset`, `command` | When the committed value would change | After `ui-input-request` (when that was accepted) |
| `ui-value-change` | no | `{value, iso, reason}` | Only after an accepted **uncontrolled** change of the committed value. Never for `update()`, never for a controlled change. | After the accepted `ui-value-request` |
| `ui-view-change` | no | `{view, revision, reason}` where `reason` is one of `init`, `buffer`, `value`, `options`, `refresh`, `focus`, `reset`, `locale` | After every change that alters the descriptor, once per revision | After the state change that caused it |

Notes:

- `ui-input-request` and `ui-value-request` are separate channels. One keystroke can produce both, which is not a duplicate: each channel receives exactly one request per user edit.
- No native `input` or `change` events are dispatched or cancelled by the controller. The hidden carrier never receives an `input` event from the controller. The form family's `attachField` group mode listens for `input`, `change`, `focusout` and `invalid` on the segments. Because `beforeinput` is prevented, typing dispatches no `input` event, so the group does not double-count edits. `touched` is set by `focusout` through the form family, and the controller calls `field.edited()` and `field.commit()` on accepted changes (section 15, issue C-2).
- The element's `eventOptions()` returns callbacks that call `emit(this, name, detail)` and return its boolean, so `preventDefault()` on the element is the refusal path, as the shared rules require.

## 12. Source differences

| Id | Source behaviour | Keel behaviour | Reason | Authority | Affected cases |
| --- | --- | --- | --- | --- | --- |
| SD-1 | Segments are `contenteditable` `span`s with `role="spinbutton"`. | Segments are `<input type="text" role="spinbutton">` (D-A). | Native caret, IME, validity and focus. The form family's group mode needs native controls. | Orchestrator classification, not user-approved | 003, 010, 011 |
| SD-2 | A partial buffer keeps the last complete value. | A partial buffer clears the committed value to `null` (D-B). | The submitted value must not describe an edit the user has cleared. | Orchestrator classification, not user-approved | 003, 006, 009 |
| SD-3 | A complete calendar-invalid buffer keeps the last value until blur. | The committed value becomes `null` while the buffer is invalid, and blur constrains it, as the source does at blur. | Consistency with SD-2. | Orchestrator classification | 006 |
| SD-4 | Enter does not submit the form from a segment. | Enter submits the form natively (D-C). | A text input's implicit submission. | Orchestrator classification | 009 |
| SD-5 | Two inputs can carry `name`: the `Input` hidden input and the `HiddenDateInput`, which submits a local date-time and drops the zone. | One hidden carrier submits `value.toString()`, keeping the zone (D-D). | One entry per name, zone kept. | Orchestrator classification | 002, 009 |
| SD-6 | The description "Selected Date: …" is an injected description node through `useDescription`. | The text comes from the view's `valueSummary` in a host-rendered `value-summary` part, referenced with `life.tokens`. | No injected nodes in the body or outside the component (D-005, D-030 precedent). | Orchestrator classification | 010 |
| SD-7 | `autoComplete` is written on the hidden input for browser autofill. | Passed through to the carrier only. A hidden input is not autofilled in practice, and no autofill is promised. | No effective autofill path for a segmented editor. | Orchestrator classification | none (documented) |
| SD-8 | A buffer edit has no cancelable request. | `ui-input-request` (D-044). | The shared protocol for buffer text. | Orchestrator, D-044 | 003, 007 |
| SD-9 | IME composition is accepted only as AM or PM. | The same rule, implemented in `input`. | Source parity. Recorded because WebKit has only synthetic composition evidence. | Source parity | 003 (composition case) |
| SD-10 | `Mod+a` is a no-op in a segment (Firefox workaround). | Native select-all within the input. | A text input's native behaviour. | Native-platform | none |
| SD-11 | Placeholder defaults use `now()` when no placeholder is supplied. | Placeholder defaults use the controlled clock's "today" at attachment, update and refresh (the calendar's rule). | Deterministic tests; the calendar's precedent. | Orchestrator classification | 004, 005 |
| SD-12 | `autoFocus` uses `focusManager.focusFirst()` in an effect after mount. | Focus is applied after the first acknowledged view, once. | Focus waits for an acknowledged revision (section 4.4). | Orchestrator classification | 010 |
| SD-13 | `isDateUnavailable` affects only validation. | Same, plus a calendar-cell style is not applied (no calendar in this family). | Source parity. | Source parity | 006 |
| SD-14 | VoiceOver on iOS receives `role="textbox"` on segments because spin buttons cannot be focused with it. | Not reproduced in this draft. The `role` stays `spinbutton` on all engines. | The spin-button role on a text input is the first thing DATE-FIELD-010 verifies. iOS behaviour needs manual evidence. | Evidence gap (section 14) | 010 (manual) |

## 13. Acceptance matrix

Every case runs in Chromium, Firefox and WebKit (projects "3") unless marked. Each title begins with its requirement ID. The shared test harness is `componentFile` with `entry: '/build/elements/date-field.js'`, `tags: ['ui-date-field']`, `verifyReleased: expectReleased`, `styleOwnership: []`, `controlledClock: true` and `contextOptions: {locale: 'en-US', timezoneId: 'America/New_York'}`. Direct-attachment cases import `/build/behaviours/date-field.js`. Form and button composition cases import `/build/elements/form.js` into the page.

The controlled clock starts at 2026-01-01T12:00:00Z, so "today" in New York is 1 January 2026. Date-sensitive cases pin their value, placeholder and zone explicitly. The reference month is March 2026. The DST cases use 8 March 2026 (spring-forward gap, 02:00 to 03:00 local in New York) and 1 November 2026 (fall-back, 01:00 to 02:00 repeated).

### 13.1 Brief requirements, expanded

| Req | Variant, state or transition | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| 001 | Descriptor render, complete date | Listener renders a complete date; `refresh({viewRevision})` | Segments show `03`, `14`, `2026` in order with names from the view; `aria-valuenow` matches | `DATE-FIELD-001 a plain host renders a complete date from the descriptor` |
| 001 | Empty placeholder | Uncontrolled, no value, placeholder `2026-03-14` | Segments show placeholder text; inputs have empty values; `data-ui-state` includes `empty` | `DATE-FIELD-001 an empty field renders placeholders and no value` |
| 001 | Plain refresh does not acknowledge | Descriptor published; call `refresh()` without argument | Revision remains pending; focus unchanged | `DATE-FIELD-001 a plain refresh does not acknowledge a pending descriptor` |
| 001 | Invalid acknowledgement argument | `refresh({viewRevision: 0})` and `refresh('x')` | `TypeError` for each, no state change | `DATE-FIELD-001 an invalid refresh argument throws` |
| 002 | Date-only value | `defaultValue: '2026-03-14'` | `FormData` `start-date=2026-03-14`; `value` is `CalendarDate` | `DATE-FIELD-002 a date-only value is submitted as a date` |
| 002 | Local date-time value | `defaultValue: '2026-03-14T09:30'`, granularity minute | `FormData` `2026-03-14T09:30:00`; `value` is `CalendarDateTime` | `DATE-FIELD-002 a local date-time value keeps its kind` |
| 002 | Zoned value | `defaultValue: '2026-03-14T09:30:00+00:00[Europe/London]'` | `FormData` keeps the offset and zone; zone text visible | `DATE-FIELD-002 a zoned value is submitted with its zone` |
| 002 | Zone hidden | As above with `hideTimeZone` | Zone text absent; `FormData` unchanged | `DATE-FIELD-002 hiding the zone label keeps the zone in the value` |
| 002 | Object and string values are equal | `defaultValue` as `CalendarDate` and as ISO | Same `FormData` and same `view` | `DATE-FIELD-002 an object value and its ISO string behave identically` |
| 002 | Kind preserved after an edit | Date-time value, increment minutes | Still `CalendarDateTime` after commit | `DATE-FIELD-002 an edit keeps the value kind` |
| 002 | Mismatched granularity | `CalendarDate` with `granularity: 'second'` | `TypeError`; element `data-ui-ready="false"` | `DATE-FIELD-002 a granularity the value kind lacks is rejected` |
| 003 | Digits advance (day) | Focus day, type `1`, `4` | Two digits advance focus to the next segment (after acknowledgement); value updated | `DATE-FIELD-003 two day digits advance to the next segment` |
| 003 | Overflow replaces (month) | Type `1`, then `3` | Month shows `3` | `DATE-FIELD-003 a digit that cannot extend a month replaces it` |
| 003 | Arrow up and down, wrap | Month 12, `ArrowUp`; month 1, `ArrowDown` | Wraps to 1 and 12 | `DATE-FIELD-003 arrow keys wrap at the segment limits` |
| 003 | Page steps | Month, `PageUp`; day, `PageDown` | Month plus 2; day minus 7 | `DATE-FIELD-003 page keys step by the source amounts` |
| 003 | Home and End | Year, `Home` and `End` | Year 1 and 9999 (or the calendar limit) | `DATE-FIELD-003 Home and End set the segment limits` |
| 003 | Backspace shrinks digits | Day `14`, Backspace | Day shows `1` and value becomes the 1st | `DATE-FIELD-003 backspace removes a digit` |
| 003 | Backspace clears the last digit | Day `1`, Backspace | Segment shows placeholder; value null; `ui-value-request` with reason `incomplete` | `DATE-FIELD-003 clearing the last digit clears the value` |
| 003 | Delete key | Day `14`, Delete | Same as Backspace | `DATE-FIELD-003 the Delete key edits like Backspace` |
| 003 | Backspace on placeholder moves back | Focus empty month after day, Backspace | Focus moves to the previous editable segment | `DATE-FIELD-003 backspace on an empty segment moves focus back` |
| 003 | Tab order skips literals | Tab through a date | Focus visits month, day, year only; literals not focusable and `aria-hidden` | `DATE-FIELD-003 tabbing visits editable segments and skips literals` |
| 003 | Partial clear never submits old value | Date set; clear day; read `FormData` | `FormData` `start-date=` (empty); value null | `DATE-FIELD-003 a partial edit never submits the old complete date` |
| 003 | Edit after partial restores | As above, then type a full day | Value committed again; `ui-value-request` with reason `input` | `DATE-FIELD-003 completing a partial date commits it again` |
| 003 | Ctrl or Meta shortcut not intercepted | `Control+a` in a segment | Native select-all; no value change | `DATE-FIELD-003 editing shortcuts are native` |
| 003 | IME composition, AM or PM | Composition ends with `a` in dayPeriod | AM set; composition text not left in the input | `DATE-FIELD-003 a composed AM marker is accepted and nothing else is` (Chromium CDP, Firefox `insertText`, WebKit synthetic: each recorded) |
| 003 | Paste ignored | Paste text into a segment | No change; prevented `beforeinput` | `DATE-FIELD-003 paste into a segment is not applied` |
| 003 | Buffer request cancelled | `ui-input-request` prevented | Segment reverts; no value request | `DATE-FIELD-003 a refused keystroke leaves the segment unchanged` |
| 003 | Readonly refuses edits | Readonly, type digits, arrows | No change; segments still focusable | `DATE-FIELD-003 readonly segments are focusable and refuse edits` |
| 003 | Disabled not focusable | Disabled | Tab skips every segment | `DATE-FIELD-003 disabled segments are skipped by tabbing` |
| 004 | Granularity day | `granularity: 'day'` | Three segments: month, day, year (en-US) | `DATE-FIELD-004 day granularity shows date segments only` |
| 004 | Granularity hour | `granularity: 'hour'` on a date-time | Date segments, hour, dayPeriod (12-hour) | `DATE-FIELD-004 hour granularity stops at the hour` |
| 004 | Granularity minute | as minute | Adds minute; no second | `DATE-FIELD-004 minute granularity adds minutes` |
| 004 | Granularity second | as second | Adds second | `DATE-FIELD-004 second granularity adds seconds` |
| 004 | Invalid granularity | Second with a date | `TypeError`, unready | `DATE-FIELD-004 an unsupported granularity throws` (also DATE-FIELD-002) |
| 004 | Leading zeros | `shouldForceLeadingZeros`, day 5 | Shows `05` | `DATE-FIELD-004 forced leading zeros pad day and month` |
| 004 | Hour cycle 12 | 14:30 in en-US | `02`, `PM`, dayPeriod present | `DATE-FIELD-004 a 12-hour cycle shows AM and PM` |
| 004 | Hour cycle 24 | `hourCycle: 24` | `14`, no dayPeriod | `DATE-FIELD-004 a 24-hour cycle shows no day period` |
| 004 | Midnight and noon in 12 hours | 00:30 and 12:30 | `12 AM`/`12 PM` forms per the source mapping | `DATE-FIELD-004 midnight and noon are 12 in the twelve-hour cycle` |
| 004 | dayPeriod typing | Type `p`, then `a` | PM, then AM; focus advances after match | `DATE-FIELD-004 typing a day-period marker sets it` |
| 004 | dayPeriod arrows | `ArrowUp` on dayPeriod | Toggles AM and PM | `DATE-FIELD-004 the day period steps between AM and PM` |
| 005 | en-US order | `locale: 'en-US'` | Month, day, year | `DATE-FIELD-005 en-US orders month, day and year` |
| 005 | de-DE order | `locale: 'de-DE'` | Day, month, year with dots | `DATE-FIELD-005 de-DE orders day, month and year` |
| 005 | ja-JP order | `locale: 'ja-JP'` | Year, month, day | `DATE-FIELD-005 ja-JP orders year, month and day` |
| 005 | Non-Latin numerals | `locale: 'ar-EG'` (Arabic-Indic digits) | Display digits in Arabic-Indic form; submitted ISO ASCII | `DATE-FIELD-005 non-Latin numerals display, and submit as ASCII ISO` |
| 005 | Hebrew calendar | `locale: 'en-US-u-ca-hebrew'` | Display year and month in the Hebrew calendar; submitted ISO Gregorian | `DATE-FIELD-005 the Hebrew display calendar submits Gregorian ISO` |
| 005 | Japanese calendar and era | `locale: 'ja-JP-u-ca-japanese'` | Era segment present; typing the era marker | `DATE-FIELD-005 the Japanese calendar shows and edits eras` |
| 005 | Buddhist and Islamic calendars | `-u-ca-buddhist`, `-u-ca-islamic-umalqura` (generated, two) | Calendar identifier in `view`; year offset; ISO Gregorian | `DATE-FIELD-005 the <buddhist\|islamic-umalqura> calendar displays and submits ISO` (generated, 2) |
| 005 | Gregorian era | `en-US` with a BC date | Era segment, typing `B` for BC | `DATE-FIELD-005 typing the first letter of an era selects it` |
| 006 | Leap day | `2028-02-29` | Accepted; `FormData` `2028-02-29` | `DATE-FIELD-006 a leap day is accepted in a leap year` |
| 006 | Invalid leap day, constrained on blur | Type 29 February 2026 and leave | Committed value 28 February 2026 after blur; `ui-value-request` reason `blur`; `FormData` `2026-02-28` | `DATE-FIELD-006 an impossible day is constrained on blur` |
| 006 | Month length | April, day 31 | Typed 31 is displayed but not committed; blur constrains to 30 | `DATE-FIELD-006 day 31 in April is constrained on blur` |
| 006 | Minimum | `minValue: '2026-03-10'`, value 2026-03-09 | Committed, invalid (`aria-invalid`, `data-ui-state` invalid), message "Value must be 10 March 2026 or later." | `DATE-FIELD-006 a value below the minimum is committed and invalid` |
| 006 | Maximum boundary equal | value equal to maximum | Valid | `DATE-FIELD-006 a value equal to the maximum is valid` |
| 006 | Unavailable | `isDateUnavailable` returns true for 14 March | Committed, invalid, message "Selected date unavailable." | `DATE-FIELD-006 an unavailable date is committed and invalid` |
| 006 | Gap in daylight saving | New York, 8 March 2026 at 02:30 (zoned) | Gap resolved by the library (03:30 EDT); value is that instant | `DATE-FIELD-006 a time in a spring-forward gap resolves forward` |
| 006 | Fold in daylight saving | New York, 1 November 2026, 01:30 (first occurrence) | Value keeps the first occurrence offset `-04:00` | `DATE-FIELD-006 the first occurrence of a repeated hour keeps its offset` |
| 006 | Zone label does not change instant | `hideTimeZone` over a zoned value | Same `FormData` and instant | `DATE-FIELD-006 hiding the zone label does not change the instant` |
| 006 | Hour stepping across fall-back | Zoned value at 01:30 EDT; `ArrowUp` | Steps through the zone's repeated hour by the date model | `DATE-FIELD-006 hour steps follow the zone across fall-back` |
| 006 | Year limits | Year 9999, `ArrowUp` | Follows the calendar's cycle (round) | `DATE-FIELD-006 year steps follow the calendar cycle at the limit` |
| 007 | Locale changed during edit | Partial buffer; `update({locale: 'de-DE'})` | Buffer discarded; accepted value unchanged; no request; view revision with reason `locale` | `DATE-FIELD-007 changing the locale discards a partial edit` |
| 007 | Calendar changed during edit | Partial buffer; `locale` with Hebrew calendar | Buffer discarded; display Hebrew; ISO unchanged | `DATE-FIELD-007 changing the calendar keeps the committed value` |
| 007 | Hour cycle changed during edit | Partial buffer; `hourCycle: 24` | Buffer rebuilt from accepted value | `DATE-FIELD-007 changing the hour cycle rebuilds the display` |
| 007 | Host value during edit | Partial buffer; host sets `value` | Buffer discarded; host value displayed | `DATE-FIELD-007 a host value replaces an edit in progress` |
| 007 | Uncontrolled, default changed | `defaultValue` option change while uncontrolled and not edited | Accepted value unchanged (defaults apply on reset only) | `DATE-FIELD-007 a changed default does not replace an uncontrolled value` |
| 008 | Old revision delayed | Publish revision 1; delay its render; publish 2; ack 1 | Ack 1 ignored; focus stays on the rendered segment of revision 2 | `DATE-FIELD-008 an obsolete acknowledgement does not focus a node` |
| 008 | Old segment never focused | Revision 1 segment removed before ack; ack 1 | Old node never receives focus | `DATE-FIELD-008 an obsolete segment id never receives focus` |
| 008 | Ack current | Ack 2 | Focus recovers to the target segment | `DATE-FIELD-008 acknowledging the current revision applies the pending focus` |
| 008 | Missing key | Descriptor with a key absent from the DOM; ack | Ack ignored; error reported once | `DATE-FIELD-008 an acknowledgement with a missing segment key is ignored` |
| 009 | Native required empty | `required`, native; `form.requestSubmit()` | Submission blocked; first empty segment focused; `invalid` event | `DATE-FIELD-009 a required empty field blocks native submission` |
| 009 | Native required, partial | `required`, native, one segment empty | Blocked; empty segment focused | `DATE-FIELD-009 a partial required date blocks submission` |
| 009 | Aria mode | `validationBehavior: 'aria'`, required, empty | Not blocked; `aria-required` on segments; message displayed immediately when `validate` returns one | `DATE-FIELD-009 aria mode never blocks submission` |
| 009 | Native range message | Value outside min, native mode | Custom validity blocks; message displayed | `DATE-FIELD-009 an out-of-range value blocks native submission` |
| 009 | Server error | `ui-form` `validationErrors: {'start-date': 'Taken'}` | Error text in `error` part; cleared by an accepted commit | `DATE-FIELD-009 a server error clears on a committed edit` |
| 009 | Disabled not submitted | Disabled, named | No `FormData` entry | `DATE-FIELD-009 a disabled date is not submitted` |
| 009 | Readonly submitted | Readonly, named | Entry present with value | `DATE-FIELD-009 a readonly date is submitted` |
| 009 | Form reset to default | Uncontrolled, edited, then `form.reset()` | Restored to `defaultValue`; `ui-value-change` reason `reset` | `DATE-FIELD-009 a native reset restores the default value` |
| 009 | Controlled reset refused | Controlled; reset; host refuses | Value unchanged; `ui-value-request` reason `reset` | `DATE-FIELD-009 a controlled reset can be refused` |
| 009 | Native autofill absent | `autocomplete` on carrier | Attribute present; no behaviour asserted | `DATE-FIELD-009 autocomplete is passed through to the carrier` |
| 010 | Markup by innerHTML | Full markup; no stylesheet | Group named by label; segments `spinbutton` with names; `aria-value*` present; no style attribute | `DATE-FIELD-010 innerHTML markup exposes the group and spinbuttons` |
| 010 | Role on text input, all engines | Accessibility snapshot of a segment | `spinbutton` role exposed in all three engines | `DATE-FIELD-010 a text input exposes the spinbutton role in every engine` |
| 010 | Readiness | Attach with parts; data-ui-ready | `false` while parts incomplete; `true` after attach | `DATE-FIELD-010 readiness waits for required parts` |
| 010 | Properties before upgrade | Unregistered tag subclass; set `defaultValue`, `granularity`, then register | Properties applied | `DATE-FIELD-010 properties assigned before upgrade are recovered` |
| 010 | Summary description | `value-summary` rendered; `valueSummary` non-empty | `aria-describedby` on the first segment includes summary | `DATE-FIELD-010 the value summary describes the group` |
| 010 | Auto focus once | `autoFocus: true` | Focus on first editable segment after first ack; not again after a refresh | `DATE-FIELD-010 autoFocus focuses once after the first acknowledgement` |
| 011 | Snapshot replacement | Set `minValue`, then `update({})` | Bound removed; invalid state cleared | `DATE-FIELD-011 a complete snapshot removes stale bounds` |
| 011 | Relevant parts replaced | Host re-renders segments with a new key set; refresh | Stale nodes removed; new nodes bound | `DATE-FIELD-011 replaced segment parts are bound after refresh` |
| 011 | One user action, one request | Single increment | One `ui-input-request` and one `ui-value-request` (each channel once) | `DATE-FIELD-011 one increment produces one request per channel` |
| 011 | Nested component boundary | `ui-date-field` nested in another `ui-*` wrapper within the page | Outer parts exclude inner segments | `DATE-FIELD-011 nested component parts are excluded` |
| 012 | Refuse one, accept another | Controlled; first request refused; second accepted synchronously | Committed value and segments equal the accepted one; `FormData` agrees | `DATE-FIELD-012 a synchronous host acceptance wins over a refusal` |
| 012 | External replacement after refusal | Refuse; then host sets another value later | Committed value equals the replacement; no request for the replacement | `DATE-FIELD-012 an external replacement after refusal is displayed` |
| 012 | Options update emits nothing | `update()` with a new value | No `ui-value-request`, no `ui-value-change` | `DATE-FIELD-012 an options update emits no user request` |
| 012 | Non-value channel (N/A) | none | Not applicable: the family has one value channel (committed value). Buffer and focus are not value channels. | `DATE-FIELD-012 the buffer channel is not a value channel (N/A reason recorded)` |
| 013 | Disconnect during edit | Partial buffer; remove the element; reconnect the same element | Buffer gone; uncontrolled accepted value preserved; no stale ack applied | `DATE-FIELD-013 a reconnected field discards an edit in progress` |
| 013 | Pending focus after disconnect | Pending focus, disconnect, replace fixture, ack old revision | Old target never focused | `DATE-FIELD-013 a pending focus does not survive removal` |
| 013 | Focused segment removed | Focused day segment removed by the host; ack | Focus moves to the previous editable segment | `DATE-FIELD-013 removing the focused segment moves focus to the previous one` |
| 013 | Blur commit after destroy | Complete invalid buffer; destroy; then blur | No request emitted | `DATE-FIELD-013 a blur after destroy emits nothing` |
| 013 | Resources released | Each case end | `verifyReleased` at baseline | `DATE-FIELD-013 a removed field releases every listener and observer` (shared with DATE-FIELD-015) |
| 014 | Two instances | Two fields with distinct names | Values, IDs and focus independent | `DATE-FIELD-014 two instances keep values and focus independent` |
| 014 | Nested in form | Field inside `ui-form` | Form reset and server errors reach the field by name | `DATE-FIELD-014 a field inside a form is reset by the form` |
| 014 | Destroy restores only owned | Host sets `role` on container before attach; host changes `aria-describedby` after attach; destroy | Host `role` kept; later host `aria-describedby` tokens kept; owned tokens removed | `DATE-FIELD-014 destroy restores only controller-owned attributes` |
| 014 | Destroy removes generated ids | Segment without `id`; destroy | Generated `id` removed | `DATE-FIELD-014 destroy removes generated segment identifiers` |
| 015 | Sequence twice | Run the case sequence twice on one page | Shared leak assertions return to baseline | `DATE-FIELD-015 running the cases twice returns to the baseline` |
| 015 | Deterministic alternative order | Run the cases in a fixed alternative order | Identical outcomes and baseline | `DATE-FIELD-015 an alternative order gives identical outcomes` |

### 13.2 New requirements from this expansion

| Req | Variant, state or transition | Setup and input | Observable result | Case title |
| --- | --- | --- | --- | --- |
| 101 | `ui-input-request` cancelled | Prevent the buffer request | Segment reverts; no value request | `DATE-FIELD-101 a cancelled buffer request leaves the field unchanged` |
| 101 | `ui-value-request` cancelled (uncontrolled) | Prevent the value request | Buffer reverts to accepted; no change event | `DATE-FIELD-101 a refused uncontrolled commit reverts the buffer` |
| 101 | `onValueRequest` returns `false` (direct) | Direct attachment | As above | `DATE-FIELD-101 a direct callback refusal reverts the buffer` |
| 102 | Literals rendered by the host | Literal `/` and `,` separators | Hidden from AT; not focusable; keys skip them | `DATE-FIELD-102 literal separators are hidden and skipped` |
| 102 | Bidirectional isolates | Hour and minute in an RTL locale | Literal isolate characters rendered; numeric segments `dir="ltr"` | `DATE-FIELD-102 numeric segments keep left-to-right order in RTL` |
| 103 | Partial buffer, committed value null | Empty field; type day only | Carrier `''`; no value request | `DATE-FIELD-103 a partial date on an empty field submits nothing` |
| 103 | Partial buffer, committed value set, refused null | Refuse the `incomplete` request | Buffer reverts; accepted kept | `DATE-FIELD-103 a refused clear reverts the partial edit` |
| 103 | Complete invalid, committed value set | Type 30 February | Committed `null` (`incomplete`), displayed invalid until blur | `DATE-FIELD-103 an invalid calendar date clears the committed value until blur` |
| 104 | Placeholder value sets structure | `placeholderValue` as date-time, no value | Granularity from placeholder; empty display | `DATE-FIELD-104 a placeholder value sets the structure without committing` |
| 104 | Increment on unset segment | Empty field; `ArrowUp` on day | Day set to placeholder's day then stepped (source `cycle`) | `DATE-FIELD-104 the first step of an unset segment uses the placeholder` |
| 104 | Placeholder not committed | Placeholder set; no edit | Committed value stays null | `DATE-FIELD-104 a placeholder is never committed` |
| 105 | Text editing never changes committed text | Type with composition in another segment | Composition text reverted in `input` | `DATE-FIELD-105 composition text is reverted on input` (Chromium and Firefox; WebKit synthetic only, recorded) |
| 105 | Compositions resolved once | One composition | One value request at most | `DATE-FIELD-105 one composition produces at most one request` |
| 106 | Controlled refusal reverts | Refuse; no host update | Buffer reverts; `FormData` unchanged | `DATE-FIELD-106 a refused controlled edit reverts the segment` |
| 106 | Host update during request | Host sets a different value inside the handler | Host value wins; buffer discarded | `DATE-FIELD-106 a host update during a request supersedes the edit` |
| 106 | Stale request outcome | Two edits; first request resolves after second | Second edit's outcome applies only | `DATE-FIELD-106 a stale request outcome is ignored` |
| 107 | Min bound and steps | Day at minimum; `ArrowDown` | Wraps to maximum per the source (not clamped) | `DATE-FIELD-107 steps wrap rather than clamp at the bounds` |
| 107 | Validation display order | Native mode, out of range, change event | Errors displayed at change and at invalid | `DATE-FIELD-107 native errors display at change and invalid` |
| 108 | Calendar cycle at era boundary | Year 1 AD, `ArrowDown` | Crosses to 1 BC per cycle | `DATE-FIELD-108 year steps cross the era boundary` |
| 109 | Focus restoration after ack | Auto-advance pending | Focus on target only after acknowledgement | `DATE-FIELD-109 auto-advance waits for the acknowledgement` |
| 110 | Attribute projections | Each state on root and segment | `data-ui-state`, `data-ui-segment`, `data-ui-placeholder` agree with the view | `DATE-FIELD-110 projections agree with the descriptor` |
| 110 | Activity and result not projected | Any state | `data-ui-activity` and `data-ui-result` absent | `DATE-FIELD-110 no activity or result attribute is written` |
| 111 | Form protocol order | Named field, edit, submit | Accepted value submitted; `touched` after blur | `DATE-FIELD-111 a submitted edit reflects the accepted value` |
| 111 | Form validity with group | Native required, group carrier | Custom validity on first enabled segment | `DATE-FIELD-111 the first enabled segment carries the validity` |

Coverage notes for the table:

- The matrix has 127 rows: 103 rows for the 15 brief requirements (001 to 015) and 24 rows for 11 new requirements (101 to 111). A row names one case, except where it says "generated" and gives a count. The number of executed Playwright tests follows from the final case names at freeze, so it is not fixed here.
- Engine-specific cases record the engine difference in a comment, and every project keeps an assertion. No case is skipped.
- Manual evidence is listed separately in section 14.

## 14. Evidence gaps

| Gap | Why it matters | Smallest additional evidence |
| --- | --- | --- |
| iOS VoiceOver with the `spinbutton` role on a text input | The source switches the role on iOS because spin buttons cannot be focused there. This draft keeps `spinbutton`. | Manual VoiceOver check on iOS Safari (SD-14). |
| NVDA and JAWS announcement of stepping | Assertions prove the attributes, not the speech. | Manual checklist run before release. |
| Real IME on WebKit | WebKit has synthetic composition only. | Manual Japanese and Korean input on macOS. |
| Physical touch | Playwright touch emulation is not a physical device. | Manual check on a touch device. |
| `Intl.DisplayNames` with `dateTimeField` in Firefox | The segment names depend on it in this engine. | DATE-FIELD-010 records the name source; the fallback is tested by forcing it. |

## 15. Contract issues for the orchestrator

Each issue states the evidence, the decision needed and my proposal. None of them is approved by this draft.

**C-1. Two extension attributes and the registry.** `STATE_EXTENSIONS` in `src/internal/state.ts` has no segment or placeholder attribute. Proposed additions, owned by `date-field`:

```ts
'data-ui-segment': ['era', 'year', 'month', 'day', 'dayPeriod', 'hour', 'minute', 'second'],
'data-ui-placeholder': ['true'],
```

They are separate attributes, never `data-ui-state` tokens (D-015). No event name is added; `ui-input-request`, `ui-value-request`, `ui-value-change` and `ui-view-change` already exist.

**C-2. Form composition for segmented inputs.** The form family's `attachField` (`src/behaviours/form/field.ts`) supports group mode: `group: {surface, items}` with the first enabled item as the validity carrier. I propose this family use group mode with:

- `surface`: the `input` container, which carries the form family's owned `aria-labelledby`, `aria-describedby` and `aria-invalid` tokens.
- `items`: `() => segmentInputs`, the editable segment inputs, read on every observation.
- `events: 'native'`, so the form family's `focusout` and `invalid` listeners take effect. Because `beforeinput` is prevented, typing dispatches no `input` event, so the listeners do not double-count edits.
- `source: {value: () => effectiveIso, baseline: () => defaultIso}`, where `effectiveIso` is the accepted ISO string, or `''` when the buffer is non-committable (section 9.4).
- `validate: (iso) => builtinMessages(iso, options)`, a pure function of the string and the options. It returns no message for a value that is required-empty, because native `required` on the segments reports that.
- `names: [name]`, the carrier's name, so server errors arrive by name.
- `invalid: options.invalid`.

The controller calls `field.edited()` after each accepted buffer edit and `field.commit()` after each accepted value change. `validationBehavior` is passed through. Required native validity is set on the segments as described in section 6.2.

The question for the orchestrator is whether the form family's group mode is frozen as it stands, with the behaviour this contract relies on: first enabled item as carrier, custom validity owned by the family, and `aria-*` tokens on the surface. The consumer documentation says so, but I could not verify the implementation here beyond the public signatures.

**C-3. Validity from the effective value.** Group mode calls `validate` again only when the function or the value changes. Built-in messages depend on the options and the value, so changing the effective value is enough to refresh them. The one case the value does not capture is a change in the `required` option, which replaces the snapshot and is therefore a change of function. This should be confirmed against the form family's implementation.

**C-4. Localised strings.** The source has 34 locale files for the datepicker strings under `packages/react-aria/intl/datepicker/`. The English keys used here are `era`, `year`, `month`, `day`, `hour`, `minute`, `second`, `dayPeriod` (AM/PM), `timeZoneName`, `selectedDateDescription`, `selectedTimeDescription` and the three validation messages from `packages/react-stately` (`rangeUnderflow`, `rangeOverflow`, `unavailableDate`). Proposal: port them into `src/behaviours/date-field/strings.ts` with the Apache-2.0 attribution header, following `color-strings.ts`. The date-picker family can then import the same table through this family's public interface. The file size needs measuring at port time. The source's `@internationalized/string` dictionary is not a dependency here, so I propose a small lookup with the source's language-then-English fallback, written in the family. This is a new dependency decision only if the orchestrator prefers the library, which would be C-5.

**C-5. No new dependency.** `@internationalized/date` and `@internationalized/number` are already declared (D-007). The source's `@internationalized/string` (used for the string dictionaries) and `react-aria`'s `useDescription` are not adopted. If the orchestrator wants `@internationalized/string` for the locale lookup, that is a separate dependency decision for `package.json`, which this family may not edit.

**C-6. The segment model is family-owned, and date-picker and time-field consume it.** The arithmetic in section 9 (the buffer, typing, stepping, committing, placeholders, the 12/24-hour mapping and the validation result) is needed by the date picker, the date-range picker and the time field. The orchestrator asked for a stated interface. The proposal is in section 16. The model stays in `src/behaviours/date-field/` (allowed), not `src/internal/`, which is orchestrator-owned and forbidden for this worker. If the orchestrator prefers it in `src/internal/date.ts`, that is a shared-file change.

**C-7. `focus()` and no `propose()`.** The contract exposes `focus()` only. A date-picker needs to set the value (through `options.value`), not to propose one. If the orchestrator wants `propose(value)` with text-field semantics, it needs a reason of `command` on the request and a definition of how it interacts with a partial buffer. I propose deferring it.

**C-8. Enter submission.** SD-4 keeps native implicit submission. If the orchestrator wants Enter not to submit, the rule belongs in the element's keydown handling, which conflicts with the form family's native-first stance. My recommendation is native behaviour.

**C-9. Required on every segment.** Native `required` on each segment (section 6.2) makes every empty segment block submission in native mode. The alternative is `required` on the first segment only, with custom validity carrying the rest. I recommend every segment, because a partially filled required date should point at the empty part, not only at the first segment.

**C-10. Ready before the first view.** `data-ui-ready="true"` is written by the base lifecycle on attachment. The first descriptor is published by a task after attachment, so a host that listens before connecting sees it. A host that renders nothing gets a ready element with no segments. Alternative: readiness requires an acknowledged view. That would need a base-lifecycle change (a readiness predicate), which is shared code. I recommend keeping the base behaviour and documenting it.

## 16. Composition interface for date-picker, date-range-picker and time-field

These families will call this interface without changing this family's code. It is a proposal for the orchestrator to freeze.

**Value channel.** The picker owns its own accepted date and passes it to the field as `options.value`. The field's `ui-value-request` is the picker's cue. A picker that accepts the request in its handler (synchronously) keeps the field and the picker in step. A picker that refuses the request does not change the field. A picker whose popup proposes a date sets `options.value` directly, which is a host update and emits no request.

**Segment model.** The model is a framework-independent module in `src/behaviours/date-field/model.ts` (to be written), with these exports:

```ts
export type SegmentType = 'era' | 'year' | 'month' | 'day' | 'dayPeriod' | 'hour' | 'minute' | 'second' | 'timeZoneName' | 'literal';
export type Granularity = 'day' | 'hour' | 'minute' | 'second';
export interface FieldModel {
  readonly kind: 'date' | 'dateTime' | 'zoned';
  readonly granularity: Granularity;
  readonly hourCycle: 'h11' | 'h12' | 'h23' | 'h24' | null;
  readonly calendar: Calendar;                 // @internationalized/date Calendar, display calendar
  readonly placeholder: DateValue;             // always set; from placeholderValue, else today
  readonly zone: string | null;
  segments(buffer: IncompleteDate | null, accepted: DateValue | null, locale: string): readonly SegmentView[];
  // Pure functions over the buffer; they never touch the DOM.
  step(buffer: IncompleteDate, type: EditableType, amount: number): IncompleteDate;
  set(buffer: IncompleteDate, type: EditableType, value: number | string): IncompleteDate;
  clear(buffer: IncompleteDate, type: EditableType): IncompleteDate;
  commit(buffer: IncompleteDate): { kind: 'committable'; value: DateValue } | { kind: 'partial' } | { kind: 'invalid'; constrained: DateValue };
  validation(value: DateValue | null, options: ValidationOptions): ValidationResult;
}
```

**Placeholder value.** A picker supplies `placeholderValue` for the structure of an empty field. A picker that wants the field to show a month-only structure passes `granularity: 'day'` with a `CalendarDate` placeholder; a date-range picker passes the same placeholder for both fields.

**Granularity.** Passed as `granularity`. A time field passes `hour`, `minute` or `second` with a `Time`-kind placeholder. This family's segment list is the same for both.

**Min and max.** `minValue`, `maxValue` (values or ISO strings). A range picker sets them from its anchor. Values outside the bounds are committed and invalid, so the range picker decides whether to refuse a boundary (its own policy).

**Availability.** `isDateUnavailable(date)`. It is synchronous. The date-range picker uses it with an anchor date by closing over its own state, and replaces the option when the anchor changes (a full snapshot).

**Validation.** `validation(value, options)` returns the built-in messages in the same shape the form family expects, so a picker can display the field's errors through its own surface.

**Attribute and event names.** The picker uses `ui-value-request` and `ui-value-change` for its own committed value, and `ui-view-change` for its popup descriptor. This family defines the field's descriptor only.

## 17. Assignment boundary

- Allowed files (from the assignment): `packages/design-system/src/behaviours/date-field/`, `packages/design-system/src/elements/date-field.ts`, `packages/design-system/tests/browser/date-field.spec.js`, `packages/design-system/docs/components/date-field.md`, `packages/design-system/docs/implementation/contracts/date-field.md` (this file), `packages/design-system/docs/implementation/reports/date-field.json`.
- Forbidden shared paths: `package.json`, `package-lock.json`, `packages/design-system/package.json`, `src/internal/`, `src/elements/base.ts`, `tests/browser/support/`, `vite.browser.config.ts`, `playwright.config.js`, `biome.json`, `src/index.ts`, and the rest of `docs/implementation/` except this contract and the report. The strings and model modules live under the family's own directory, so none of the forbidden paths needs editing.
- Test file: `packages/design-system/tests/browser/date-field.spec.js`, one file, `componentFile` with the settings in section 13.
- Targeted commands (from `conventions.md` section 10, port 43214):

```sh
cd /Users/andy/dev/keel/.worktrees/date-field/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43214 KEEL_TEST_OUTPUT=test-results/date-field npx playwright test -c playwright.config.js tests/browser/date-field.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43214 KEEL_TEST_OUTPUT=test-results/date-field npx playwright test -c playwright.config.js tests/browser/date-field.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/date-field src/elements/date-field.ts tests/browser/date-field.spec.js
```

- Projects: chromium, firefox and webkit, one worker (decision D-048). Every case must pass in all three.
- Dependency contracts to consume through their public interfaces only: `attachField` (group mode), `observeFormReset` (`src/internal/field.ts`), `reportValidity`, `numberFormatter` and `numberParser` (`src/internal/locale.ts`), the date wrapper (`src/internal/date.ts`), and `lifetime`, `owned`, `part`, `optionalPart`, `generateId` (`src/internal/controller.ts`).

Blockers that must be resolved before dispatch: C-1 (registry), C-2 and C-3 (confirmation of the form family's group-mode behaviour), and the freeze of D-A through D-E.

## 18. Differences and approval

- Source differences: SD-1 to SD-14 (section 12).
- Compatibility differences (recorded, not approved): D-A (native inputs for segments), D-B (partial clears the committed value), D-C (Enter submits), D-D (one hidden carrier), D-E (first enabled segment carries validity). These are my recommendations; the orchestrator must approve or reject each one.
- Native equivalents used: the hidden carrier (form submission), native text editing in segments, native sequential focus, native `required` and `readonly` and `disabled`, native pseudo-classes for hover and focus.
- Appearance and React-only exclusions: `className`, `style` functions, `render`, `slot`, `ref`, `children` render props, React context providers, `react-aria-*` default class names, the render-prop data attributes (replaced by the projections in section 10).
- Proposed deviation with authority: none outside D-A to D-E and SD-1 to SD-14.
- Breaking changes to existing Keel code: none. The family adds a new element and a new behaviour. It uses `attachField` (group mode), `observeFormReset`, `numberFormatter`, `numberParser`, `lifetime` and the date wrapper through their existing public interfaces. It does not change `form`, `text-field`, `calendar`, `range-calendar` or any shared module. The only proposed shared change is the two extension attributes in C-1.
- Uncommitted: nothing is committed. This is a draft only.

## 19. Open verification for Phase B

These are things this draft asserts but cannot verify from the repository alone. The worker verifies them in Phase B and reports the result:

1. `input type="text"` with `role="spinbutton"` exposes the spin-button role and `aria-value*` in Chromium, Firefox and WebKit (DATE-FIELD-010).
2. `Intl.DisplayNames(locale, {type: 'dateTimeField'})` availability in each engine and its fallback behaviour (section 15, C-4, and section 14).
3. The exact `attachField` group-mode behaviour summarised in C-2 and C-3.
4. The source's `CalendarDate.cycle` year rounding at the era boundary (DATE-FIELD-108), read from the installed package.
5. The composition behaviour of Firefox `insertText` against the source's `input` handler (DATE-FIELD-105).

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 53c67ac. These amendments override anything above that conflicts with them. The rule throughout: where the draft departs from the source without a reason the source would accept, the source wins.

- **A-1 (D-A accepted, gated).** Each editable segment is an `<input type="text">` with `role="spinbutton"` (SD-1). DATE-FIELD-010 measures, in all three engines and before any other segment work is built on it, that the accessibility tree reports role `spinbutton` with the name and `aria-valuenow`/`aria-valuetext`. If any engine does not, stop and return a contract issue; the decision reopens. Substituting a native input must not add behaviour the source's segment lacks (A-3).
- **A-2 (D-B rejected, source parity).** Port `useDateFieldState` exactly: while the edited segments are partial or not yet a valid date, the committed value is what the source keeps (read the pinned file and follow it line for line), not a Keel policy. Remove SD-2 and its `incomplete` reason unless the source itself commits `null` in that situation; cite the lines in the report.
- **A-3 (D-C rejected, source parity).** Enter in a segment does not submit the form, because the source's segment does not. The controller prevents Enter's implicit submission in segments (only that; Enter elsewhere in the form is untouched). Remove SD-4.
- **A-4 (D-D accepted).** One `<input type="hidden" data-ui-part="value">` carries `value.toString()` (zone kept), `''` when null, disabled with the field. The source's autofill-only `HiddenDateInput` (it sets `form=""`, so it never submits) is not reproduced; record that as an SD with autofill as the lost capability.
- **A-5 (D-E accepted; C-9 rejected).** The form family's group mode (D-065): surface is the input container, items are the editable segments, carrier the first enabled segment, `events: 'manual'`, and `source` the committed value. `required` is satisfied exactly when the committed value is non-null, as in the source: no native `required` on segments; `aria-required` where the source writes it; the missing-value message comes through the form family's validation on the carrier. Invalid focus goes to the first editable segment, as the source's form validation does.
- **A-6 (host-rendered view; calendar CA-01 and CA-03 apply).** A new view revision (`ui-view-change`) is issued only when the rendered structure changes: which segments and literals exist, their order and keys (locale, granularity, hour cycle, calendar, time zone display). Everything that changes while typing (each segment's text, which the controller writes as the input's `value`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-valuetext`, placeholder state, `disabled`, `readonly`, `tabindex`) is projected by the controller onto the host's nodes, so no keystroke waits for a host acknowledgement. Ship an opt-in generated-parts renderer (`generateParts` / `generate-parts`, off by default) in `src/behaviours/date-field/renderer.ts`, as calendar does, so an HTML-only page can use `<ui-date-field>`.
- **A-7 (C-1 rejected).** No new state extensions. The segment type is the segment's `data-ui-key` (`year`, `month`, `day`, `era`, `dayPeriod`, `hour`, `minute`, `second`; literals use `literal-<n>`), and a segment showing its placeholder carries the existing `empty` token in its `data-ui-state`.
- **A-8.** C-2 and C-3 are confirmed by the form family's types (`FieldOptions.group`, `source`, `events: 'manual'`, `FieldHandle.edited`/`commit`); prove C-3 with a case that changes `validate` and `required` and sees the displayed validation follow. C-4 (strings in `src/behaviours/date-field/strings.ts`, Apache-2.0 header), C-5, C-6 (the segment model stays family-owned, imported by later families), C-7, C-8 (superseded by A-3 for segments) and C-10 (base readiness, documented) are accepted.
- **A-9.** Any space-separated ARIA reference list uses `life.tokens` (D-068). Use `pointerPress`/`pointerPressAt` (D-047); run engines one at a time with one worker (D-048) on port 43214. Adjust the matrix for A-2, A-3, A-6 and A-7 before writing cases, and report the final row count.
- **A-10.** Before implementing: delete your untracked draft, merge `components/implementation` into `comp/date-field`, and confirm the frozen hash.

## Worker matrix revision (Phase B)

This revision is recorded by the worker against the frozen revision 1 and the orchestrator freeze (A-1 to A-10). The frozen file on the integration branch is unchanged. Each row below is one case; its title is the exact `test` title in `tests/browser/date-field.spec.js`, so the two are compared mechanically. Rows that described the superseded D-B policy (a partial edit clears the committed value and the `incomplete` reason), Enter submission (A-3 prevents it), native `required` on segments (A-5 uses aria-required and the form family), touched display (A-5, now the form family) and the new state extensions (A-7) are rewritten or removed. The renderer (A-6) and the typing-without-acknowledgement rule have their own rows. IME rows are real in Chromium over CDP and labelled as simulations in Firefox and WebKit.

Total: 138 rows. Brief requirements 001 to 015: 108 rows. New requirements 101 to 113: 30 rows. The spec has one test per row, with the same title, and a script compares the two.

| Req | Case title |
| --- | --- |
| 001 | DATE-FIELD-001 a plain host renders a complete date from the descriptor |
| 001 | DATE-FIELD-001 an empty field renders placeholders and the empty token |
| 001 | DATE-FIELD-001 a plain refresh does not acknowledge a pending descriptor |
| 001 | DATE-FIELD-001 an invalid refresh argument throws |
| 002 | DATE-FIELD-002 a date-only value is submitted as a date |
| 002 | DATE-FIELD-002 a local date-time value keeps its kind |
| 002 | DATE-FIELD-002 a zoned value is submitted with its zone |
| 002 | DATE-FIELD-002 hiding the zone label keeps the zone in the value |
| 002 | DATE-FIELD-002 an object value and its ISO string behave identically |
| 002 | DATE-FIELD-002 an edit keeps the value kind |
| 002 | DATE-FIELD-002 a granularity the value kind lacks is rejected |
| 003 | DATE-FIELD-003 two day digits advance to the next segment |
| 003 | DATE-FIELD-003 a digit that cannot extend a month replaces it |
| 003 | DATE-FIELD-003 arrow keys wrap at the segment limits |
| 003 | DATE-FIELD-003 page keys step by the source amounts |
| 003 | DATE-FIELD-003 Home and End set the segment limits |
| 003 | DATE-FIELD-003 backspace removes a digit |
| 003 | DATE-FIELD-003 clearing one segment keeps the committed value |
| 003 | DATE-FIELD-003 clearing every segment commits null |
| 003 | DATE-FIELD-003 the Delete key edits like Backspace |
| 003 | DATE-FIELD-003 backspace on an empty segment moves focus back |
| 003 | DATE-FIELD-003 tabbing visits editable segments and skips literals |
| 003 | DATE-FIELD-003 completing a cleared segment commits the new date |
| 003 | DATE-FIELD-003 editing shortcuts are native |
| 003 | DATE-FIELD-003 a composed AM marker is accepted (CDP in Chromium, simulated in Firefox and WebKit) |
| 003 | DATE-FIELD-003 paste into a segment is not applied |
| 003 | DATE-FIELD-003 a refused keystroke leaves the segment unchanged |
| 003 | DATE-FIELD-003 readonly segments are focusable and refuse edits |
| 003 | DATE-FIELD-003 disabled segments are skipped by tabbing |
| 003 | DATE-FIELD-003 Enter in a segment does not submit the form |
| 004 | DATE-FIELD-004 day granularity shows date segments only |
| 004 | DATE-FIELD-004 hour granularity stops at the hour |
| 004 | DATE-FIELD-004 minute granularity adds minutes |
| 004 | DATE-FIELD-004 second granularity adds seconds |
| 004 | DATE-FIELD-004 forced leading zeros pad day and month |
| 004 | DATE-FIELD-004 a 12-hour cycle shows AM and PM |
| 004 | DATE-FIELD-004 a 24-hour cycle shows no day period |
| 004 | DATE-FIELD-004 midnight and noon are 12 in the twelve-hour cycle |
| 004 | DATE-FIELD-004 typing a day-period marker sets it |
| 004 | DATE-FIELD-004 the day period steps between AM and PM |
| 005 | DATE-FIELD-005 en-US orders month, day and year |
| 005 | DATE-FIELD-005 de-DE orders day, month and year |
| 005 | DATE-FIELD-005 ja-JP orders year, month and day |
| 005 | DATE-FIELD-005 non-Latin numerals display, and submit as ASCII ISO |
| 005 | DATE-FIELD-005 the Hebrew display calendar submits Gregorian ISO |
| 005 | DATE-FIELD-005 the Japanese calendar shows and edits eras |
| 005 | DATE-FIELD-005 the buddhist calendar displays and submits ISO |
| 005 | DATE-FIELD-005 the islamic-umalqura calendar displays and submits ISO |
| 005 | DATE-FIELD-005 typing the first letter of an era selects it |
| 006 | DATE-FIELD-006 a leap day is accepted in a leap year |
| 006 | DATE-FIELD-006 an impossible day is constrained on blur |
| 006 | DATE-FIELD-006 day 31 in April is constrained on blur |
| 006 | DATE-FIELD-006 a value below the minimum is committed and invalid |
| 006 | DATE-FIELD-006 a value equal to the maximum is valid |
| 006 | DATE-FIELD-006 an unavailable date is committed and invalid |
| 006 | DATE-FIELD-006 a time in a spring-forward gap resolves forward |
| 006 | DATE-FIELD-006 the first occurrence of a repeated hour keeps its offset |
| 006 | DATE-FIELD-006 hiding the zone label does not change the instant |
| 006 | DATE-FIELD-006 hour steps follow the zone across fall-back |
| 006 | DATE-FIELD-006 year steps follow the calendar cycle at the limit |
| 007 | DATE-FIELD-007 changing the locale discards a partial edit |
| 007 | DATE-FIELD-007 changing the calendar keeps the committed value |
| 007 | DATE-FIELD-007 changing the hour cycle rebuilds the display |
| 007 | DATE-FIELD-007 a host value replaces an edit in progress |
| 007 | DATE-FIELD-007 a changed default does not replace an uncontrolled value |
| 008 | DATE-FIELD-008 an obsolete acknowledgement does not focus a node |
| 008 | DATE-FIELD-008 an obsolete segment id never receives focus |
| 008 | DATE-FIELD-008 acknowledging the current revision applies the pending focus |
| 008 | DATE-FIELD-008 an acknowledgement with a missing segment key is ignored |
| 008 | DATE-FIELD-008 a view revision that is not a positive integer throws |
| 009 | DATE-FIELD-009 a required empty field blocks native submission |
| 009 | DATE-FIELD-009 a required field with a committed value submits |
| 009 | DATE-FIELD-009 aria mode never blocks submission |
| 009 | DATE-FIELD-009 an out-of-range value blocks native submission |
| 009 | DATE-FIELD-009 a server error is shown through the error part |
| 009 | DATE-FIELD-009 a server error clears on a committed edit |
| 009 | DATE-FIELD-009 a disabled date is not submitted |
| 009 | DATE-FIELD-009 a readonly date is submitted |
| 009 | DATE-FIELD-009 a native reset restores the default value |
| 009 | DATE-FIELD-009 a controlled reset can be refused |
| 009 | DATE-FIELD-009 autocomplete is passed through to the carrier |
| 009 | DATE-FIELD-009 the blocked submission displays the error through the form family |
| 009 | DATE-FIELD-009 changing validate and required changes the displayed validation |
| 010 | DATE-FIELD-010 innerHTML markup exposes the group and spinbuttons |
| 010 | DATE-FIELD-010 a text input exposes the spinbutton role in every engine |
| 010 | DATE-FIELD-010 readiness waits for required parts |
| 010 | DATE-FIELD-010 properties assigned before upgrade are recovered |
| 010 | DATE-FIELD-010 the value summary describes the group |
| 010 | DATE-FIELD-010 autoFocus focuses once after the first acknowledgement |
| 011 | DATE-FIELD-011 a complete snapshot removes stale bounds |
| 011 | DATE-FIELD-011 replaced segment parts are bound after refresh |
| 011 | DATE-FIELD-011 one increment produces one request per channel |
| 011 | DATE-FIELD-011 nested component parts are excluded |
| 012 | DATE-FIELD-012 a synchronous host acceptance wins over a refusal |
| 012 | DATE-FIELD-012 an external replacement after refusal is displayed |
| 012 | DATE-FIELD-012 an options update emits no user request |
| 012 | DATE-FIELD-012 a partial buffer emits an input request and no value request |
| 013 | DATE-FIELD-013 a reconnected field discards an edit in progress |
| 013 | DATE-FIELD-013 a pending focus does not survive removal |
| 013 | DATE-FIELD-013 removing the focused segment moves focus to the previous one |
| 013 | DATE-FIELD-013 a blur after destroy emits nothing |
| 013 | DATE-FIELD-013 a removed field releases every listener and observer |
| 014 | DATE-FIELD-014 two instances keep values and focus independent |
| 014 | DATE-FIELD-014 a field inside a form is reset by the form |
| 014 | DATE-FIELD-014 destroy restores only controller-owned attributes |
| 014 | DATE-FIELD-014 destroy removes generated segment identifiers |
| 015 | DATE-FIELD-015 running the case sequence twice returns to the baseline |
| 015 | DATE-FIELD-015 an alternative order gives identical outcomes |
| 101 | DATE-FIELD-101 a cancelled buffer request leaves the field unchanged |
| 101 | DATE-FIELD-101 a refused uncontrolled commit reverts the buffer |
| 101 | DATE-FIELD-101 a direct callback refusal reverts the buffer |
| 102 | DATE-FIELD-102 literal separators are hidden and skipped |
| 102 | DATE-FIELD-102 numeric segments keep left-to-right order in RTL |
| 103 | DATE-FIELD-103 a partial date on an empty field submits nothing |
| 103 | DATE-FIELD-103 a partial edit on a controlled field keeps the host value |
| 103 | DATE-FIELD-103 an invalid calendar date keeps the committed value until blur |
| 104 | DATE-FIELD-104 a placeholder value sets the structure without committing |
| 104 | DATE-FIELD-104 the first step of an unset segment uses the placeholder |
| 104 | DATE-FIELD-104 a placeholder is never committed |
| 105 | DATE-FIELD-105 composition text is reverted on input (CDP in Chromium, simulated in Firefox and WebKit) |
| 105 | DATE-FIELD-105 one composition produces at most one request |
| 105 | DATE-FIELD-105 a composition in progress is not committed until it ends (CDP in Chromium, simulated in Firefox and WebKit) |
| 106 | DATE-FIELD-106 a refused controlled edit reverts the segment |
| 106 | DATE-FIELD-106 a host update during a request supersedes the edit |
| 106 | DATE-FIELD-106 a stale request outcome is ignored |
| 107 | DATE-FIELD-107 steps wrap rather than clamp at the bounds |
| 107 | DATE-FIELD-107 native errors display at change and invalid |
| 108 | DATE-FIELD-108 year steps cross the era boundary |
| 109 | DATE-FIELD-109 auto-advance moves focus to the next existing segment without a revision |
| 110 | DATE-FIELD-110 projections agree with the descriptor |
| 110 | DATE-FIELD-110 no activity or result attribute is written |
| 111 | DATE-FIELD-111 a submitted edit reflects the accepted value |
| 111 | DATE-FIELD-111 the first enabled segment carries the validity |
| 111 | DATE-FIELD-111 touched follows blur through the form family |
| 112 | DATE-FIELD-112 typing projects text without a view acknowledgement |
| 112 | DATE-FIELD-112 a structural change publishes a new revision only |
| 113 | DATE-FIELD-113 generateParts renders segments without host code |
| 113 | DATE-FIELD-113 generateParts is off by default and renders nothing |

## Orchestrator correction (revision 2)

Recorded at integration of `3cccdd4` (matrix revision `128c1dc`).

- **A-R2-1 (matrix).** The worker's matrix revision (138 rows: 108 for 001 to 015, 30 for 101 to 113) replaces section 9; every row has one case and passes in all three engines.
- **A-R2-2 (form field).** Segments render after attach, so the controller calls the field's `refresh()` after each render to re-read the group carrier and validation. The form family writes `touched` on the field root (`field.ts` line 295), not on the group surface; cases assert it there.
- **A-R2-3 (behaviour settled in triage, each from the source).** Typed era selection; a BC date shows the era segment (`showEra`); a `ZonedDateTime` hour step adds an absolute hour across a fall-back; the first step of an unset segment sets the placeholder without stepping; blur constrains an impossible date (30 February to 28 February); removing the focused segment moves focus to the previous editable segment (else the next), only when focus was lost; deletion runs from `keydown`, as the source does, because WebKit skips `beforeinput` for it.
- **A-R2-4 (evidence).** IME is real only in Chromium (CDP); Firefox and WebKit composition rows are labelled simulations. Fixtures set `lang` explicitly because the harness document is `en-GB`.

## Amendment (time-field P-1)

Approved by the coordinator for the time-field family. Additive and default-off: a date-field instance that sets neither option behaves exactly as before.

- **Option `maxGranularity?: 'hour'`** on `DateFieldOptions`. Mirrors the source's `maxGranularity` prop (`useDateFieldState.ts` L177 and L283 to L287). It starts the displayed segment list at hour (`createModel` `displaySegments` and the `formatOptions` `maxGranularity`). The value summary formatter also takes it, so the summary text has no date. Any other value throws `TypeError`.
- **Option `formatValue?: (value: DateValue | null) => string`** on `DateFieldOptions`. Writes the hidden carrier and the form source value. Default is `isoOf`, so the carrier, the dirty comparison and the form source are unchanged when it is absent. With the option set, the form validation reads the accepted value directly, because a composed carrier is not necessarily parseable as a date.
- Behaviour when either option is set is covered by the `time-field` family's spec, not by this one.
- Proof that the default is unchanged: `tests/browser/date-field.spec.js` passes unmodified, 138 of 138 in Chromium, Firefox and WebKit (one worker, port 43214), after this amendment.
- The change is in `src/behaviours/date-field/index.ts` and `src/behaviours/date-field/model.ts`. The consumer doc is `docs/components/date-field.md`, section "Composition options".
