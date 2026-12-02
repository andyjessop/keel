# ColorField family contract

Status: **revision 1, written by the `color-field` worker (attempt `color-field-1`), implemented in this worktree.** The orchestrator resolves the items marked **Decision for the orchestrator** before the contract is frozen. Anything marked **Difference (SD-n)**, **Proposal (P-n)** or **Issue (CF-n)** is not approved until the orchestrator says so.

Source: React Aria at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Files read raw and in full: `ColorField.tsx` (RAC), `useColorFieldState.ts`, `useColorField.ts`, `useColorChannelField.ts`, `useColorChannelFieldState.ts`. Also read: `useSpinButton.ts` (key handling, lines 78-123) and `useTextField.ts` (line 246, `name`). Citations to `useNumberField`, `useFormattedTextField`, `useScrollWheel` and `useFormReset` are taken from the number-field contract, which read them; I did not re-read them in this pass (evidence gap E-1).

## 0. Decisions for the orchestrator

| ID | Question | What I did | Section |
| --- | --- | --- | --- |
| CF-01 | **Channel mode is a number field.** The source's channel mode uses `useNumberField` (`useColorChannelField.ts` 31). Keel composes `attachNumberField` on the same root, as number-field composes text-field. The number field is kept controlled by the colour owner. | Done. Its announcer and hidden input come with it. | 4, 6 |
| CF-02 | **Step announcements in channel mode are not made.** Number-field announces only on its own accept path (`number-field/index.ts`, `accepted`), and this family refuses at that layer so the colour owner is the single source of truth. Blur announcements from number-field still happen. | Recorded as a difference (SD-6). A fix needs number-field to expose its accept path, or a second announcer, which would double-write the status part's attributes. This is another family's code, so I did not change it. | 9 |
| CF-03 | **Submitted value.** Hex mode submits the edit text on the visible input, as the source does (`useTextField.ts` 246 passes `name`, and `value` is the text). Channel mode submits one hidden number, created by number-field (N-01, approved P-1). The source also submits the visible text in channel mode (both carry `name`). | Follow number-field: one hidden input. Recorded as SD-4. | 5 |
| CF-04 | **Validation.** The source's `Validation<Color|null>.validate` callback is not exposed. Native `required`, controlled `invalid` and the form family's validation apply. This matches number-field D-08. | Recorded as SD-8. | 3 |
| CF-05 | **Unsupported host colour strings.** The brief requires deterministic rejection. I did not read `useColor.ts` in this pass, so I do not know what the source does with an invalid string. | Refuse with a TypeError before the field changes (E-3). | 3 |

## 1. Identity

| Item | Value |
| --- | --- |
| Family, public name | `color-field`, ColorField |
| Owned parts | `ColorField` (the root). Its `input` belongs to the text-field and number-field controllers; its `status` part is host-supplied |
| Tag | `ui-color-field` |
| Closest integrated family | `number-field`. Followed for composition (number-field on the root in channel mode, text-field in hex mode), the controlled number rule, the hidden submission input, the `status` part and the `refresh` lifecycle |
| Dependencies | `text-field` (`attachTextField`, hex mode), `number-field` (`attachNumberField`, channel mode, controlled), `form` (through text-field and number-field), `src/internal/color.ts` (colour model, owned by color-swatch, D-008), `src/internal/field.ts` (`observeFormReset`), `src/internal/state.ts` (`projectTokens`), `src/internal/machine.ts` |
| Implementation level | 3 for hex mode. Level 4 for channel mode, because the channel arithmetic and its scaling live in the controller and colour owner |

## 2. Anatomy

```html
<ui-color-field default-value="#336699">
  <label for="brand" data-ui-part="label">Brand colour</label>
  <input id="brand" name="brand" data-ui-part="input">
  <span data-ui-part="status"></span>
  <span data-ui-part="error" hidden></span>
</ui-color-field>
```

Channel mode adds `channel="red"` (and `color-space="rgb"` where the channel is not red, green, blue or alpha). Plain JavaScript:

```js
import '@keel/design-system/elements/color-field';
const field = document.querySelector('ui-color-field');
field.addEventListener('ui-value-request', (event) => {
  if (event.detail.value === null) event.preventDefault(); // refuse to clear
});
field.options = { value: '#336699' };
```

Direct attachment: `attachColorField(root, options)` returns `{ update, refresh, destroy, focus, value, text, validation }`. The root is written `data-ui-root="color-field"` last.

## 3. Decisions

1. **Two modes, one owner.** Without `channel`, the field is hex mode. With `channel`, it is channel mode. A colour owner (`colour-editor` in `machine.ts`, `defineMachine`/`createOwner`) holds the accepted colour and the one request awaiting the host. Both modes route every change through it. Source: `useColorFieldState.ts` 88-101; `ColorField.tsx` 141-145.
2. **Empty is `null`, never black.** Clearing the text commits `null` (source `commit`, lines 137-145). A channel edit on an empty field edits from black, in the field's space (source `useConvertColor`, `useColorChannelFieldState.ts` 76-84).
3. **Host colours.** A string in the supported grammar, a `Color`, or `null`/`''` (empty). Any other value throws a TypeError before the field changes (CF-05). Brief governs.
4. **Hex edit rule.** An edit is accepted only when it matches `^#?[0-9a-f]{0,6}$` (source `validate`, `useColorFieldState.ts` 190). So eight-digit hex cannot be typed, although a host value can carry alpha. A refused edit is reported through `ui-input-request` and cancelled edits revert after the native input event (number-field N-05, D-02).
5. **Commit parses the text.** Blur and Enter parse the text with the shared parser (`#` added if missing, source 128). Unparseable non-empty text reverts to the accepted colour (source 147-151). A parseable text that matches the accepted 24-bit value needs no request, and the text is rewritten (source `safelySetColorValue`, 108-117). Four-digit hex (`#abcd`) commits its colour; the hex text drops the alpha (source `toString('hex')`).
6. **Enter** commits and does not prevent the native form submission (source 134-139). It does not call a validation commit (E-4).
7. **Steps.** ArrowUp and PageUp increment; ArrowDown and PageDown decrement; Home goes to `#000000` and End to `#FFFFFF` (source `useSpinButton.ts` 78-123, with `useColorField.ts` 96-109 supplying the callbacks). A step starts from the parsed text, not the accepted colour (source `addColorValue`, 208-218), and clamps to 0 to FFFFFF. Keys with Shift, Alt, Control or Meta fall through, and the keys are ignored when disabled or read-only (source `useKeyboard`, `useSpinButton.ts` 76).
8. **Wheel.** On the input only, while focus is within the root, and not when disabled, read-only or `wheelDisabled`. `ctrlKey` is ignored. A horizontal-dominant wheel does not step but is prevented. `deltaY > 0` increments (source `useColorField.ts` 114-129, and `scrollingDisabled` at 128). Channel mode gets the same rule from number-field.
9. **Channel mode numbers.** The number shown is the channel in the field's space, divided by 100 when the channel is a percent channel whose range ends at 100 (saturation, lightness, brightness). The range and step are divided the same way (source `useColorChannelFieldState.ts` 45-66). Percent channels show 0 to 1 to the number controller.
10. **Channel edits keep the other channels.** An edit sets one channel on the base colour, converted to the field's space, and keeps every other channel and the alpha (source `withChannelValue`, `useColorChannelFieldState.ts` 57).
11. **Colour space.** The field's space comes from `color-space`. Red, green, blue and alpha default to rgb. Hue, saturation, lightness and brightness need `color-space`, and a channel outside its space is a TypeError (SD-7). A colour space change converts the display only; the accepted colour is unchanged.
12. **Channel label.** With no label and no `aria-label` or `aria-labelledby` on the input, the input is named by its channel's localised name (source `useColorChannelField.ts` 38-43). Hex mode has no default name (source has none).
13. **Requests.** Each accepted or refused operation makes one `ui-value-request` with reason `commit`, `increment`, `decrement`, `increment-to-max`, `decrement-to-min` or `reset`. An accepted uncontrolled change makes one `ui-value-change`. A controlled accept emits no change; the host updates `value`. An options update never emits a request or change. A value equal to the accepted one makes no request (source `safelySetColorValue`, 108-117).
14. **Reset.** The reset target is the current `defaultValue`, or, when that is absent or `null`, the colour the field had when it was attached (source `defaultColorValue`, 196, where `??` treats `null` as absent). Reset is observed with `observeFormReset` (next task, D-023) and is refused when the form's reset is cancelled. Channel mode refuses the number controller's own reset request and lets the colour owner reset, so the reset is one request, not two.
15. **Controlled.** `value` is controlled when defined (`null` or `''` is the controlled empty value). A refused request, or an accepted request on a controlled field without a host update, shows the accepted colour again (source controlled `useControlledState`).
16. **Mode and control are fixed.** `update()` refuses a switch between hex and channel mode, and between controlled and uncontrolled. The refusal is a TypeError and the field is unchanged.
17. **Projections.** The root gets `data-channel` (`hex` or the channel name), `data-ui-state` tokens `disabled`, `readonly`, `invalid` (the option or the text's validation) and `empty` (empty text and `null`). Source root attributes `data-disabled`, `data-invalid`, `data-readonly`, `data-required` and `data-channel` (`ColorField.tsx` 294-297) become these tokens, with `required` left native.
18. **Hex input attributes.** `type="text"` when absent (source 162), `autocomplete="off"`, `spellcheck="false"`, `autocorrect="off"` (source 163, 180-181). Role and value attributes are not written, so the input stays a textbox (source 174-178 removes the spin-button values).
19. **Channel input attributes.** Owned by number-field: `aria-roledescription`, `inputmode`, `type` and the hidden input (source `useNumberField`).
20. **Events.** `ui-value-request`, `ui-value-change` and `ui-input-request`, all already registered (`src/internal/events.ts`). No new name. `ui-input-request` is raised per proposed edit in both modes (D-044; number-field N-04).
21. **Owned writes.** `data-ui-root`, `data-channel`, `type` (when absent), `autocomplete`, `spellcheck`, `autocorrect` (hex), `aria-label` (channel, unlabelled only), and the root `data-ui-state` tokens. Every write is restored on destroy only if unchanged (`lifetime`). Channel mode's writes are number-field's.
22. **No style is written.** Functional geometry does not apply to a text input.

## 4. API mapping

| Source member | Keel | Notes |
| --- | --- | --- |
| `ColorFieldProps.value`, `defaultValue` | `value`, `defaultValue` (string, `Color`, `null`) | Decision 3, 14 |
| `ColorFieldProps.onChange(Color|null)` | `ui-value-request` (cancelable, detail `{value, reason, originalEvent?}`) and `ui-value-change` | Decision 13 |
| `channel` | `channel` option, `channel` attribute | Decision 9, 11 |
| `colorSpace` | `colorSpace` option, `color-space` attribute | Decision 11 |
| `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid` | `disabled`, `readOnly`, `required`, `invalid` | text-field or number-field |
| `isWheelDisabled` | `wheelDisabled`, `wheel-disabled` | Decision 8 |
| `validationBehavior` | `validationBehavior`, `validation-behavior` | passed through |
| `validate` (`Validation<Color|null>`) | not provided | CF-04, SD-8 |
| `name`, `form` | native on the visible input (hex) or on the hidden input (channel) | Decision CF-03 |
| `ColorFieldRenderProps.isDisabled`, `isReadOnly`, `isInvalid`, `isRequired`, `channel` | `data-ui-state` tokens and `data-channel` | Decision 17 |
| `ColorFieldRenderProps.state` | `handle.value`, `handle.text`, `handle.validation()` | |
| `labelProps`, `descriptionProps`, `errorMessageProps` | text-field and form families | native |
| `inputProps` | text-field (hex), number-field (channel) | Decision 18, 19 |
| `useSpinButton` keys | Decision 7 | |
| `useScrollWheel` | Decision 8 | |
| `useFormReset` | Decision 14 | |
| `useColorFieldState.increment/decrement/incrementToMax/decrementToMin` | Decision 7 (keys), no stepper parts | the source ColorField renders no stepper |
| `ColorFieldContext`, `ColorFieldStateContext`, `ColorField` render props | framework-only | no React API |
| `ColorChannelField` hidden input (`ColorField.tsx` 187-194) | number-field hidden input (CF-03) | |

## 5. State machine

One owner, `colour-editor` (`machine.ts`), states `resting` and `detached`. Context: `controlled`, `committed` (the accepted colour, or the host's when controlled), `pending` (one request awaiting the host) and `nextId`.

| From | Event | Effects | Next |
| --- | --- | --- | --- |
| resting | PROPOSE(value, reason, same) | `same`: `render`. Otherwise `request` with a new id, pending set | resting |
| resting | REVERT | `render` (unparseable text) | resting |
| resting | REQUESTED(id, cancelled) | stale id: ignored. Cancelled or controlled: `render`. Accepted: committed := pending, `render`, `accepted` | resting |
| resting | OPTIONS(controlled, committed, changed, formatChanged) | committed := host's when controlled. `render` when controlled and changed, or the format changed | resting |
| resting | DESTROY | | detached |

The controller computes `same` (hex: equal 24-bit values, or both `null`; channel: `colorsEqual`, or both `null`). Effects: `request` calls `onValueRequest` synchronously and sends `REQUESTED`; `render` writes the hex text (hex) or calls `numberField.update` with the accepted number (channel) and refreshes the root projections; `accepted` calls `onValueChange`.

In channel mode the number controller is always controlled, so it never accepts a number itself. Its request callback returns `false` after the colour owner has decided, and its `REQUESTED` then shows the number the owner has rendered.

## 6. Ownership

| Node | Written | Restored on destroy |
| --- | --- | --- |
| input (hex) | `type` if absent, `autocomplete`, `spellcheck`, `autocorrect` | yes, when unchanged |
| input (channel) | `aria-label` (unlabelled only); number-field's own | yes, when unchanged |
| root | `data-ui-root`, `data-channel`, `data-ui-state` (tokens) | yes; tokens merged per `projectTokens` |
| hidden input (channel) | number-field's | removed on destroy |

## 7. Acceptance matrix

53 cases in `tests/browser/color-field.spec.js`. Each title starts with its requirement ID. Variants are loops inside a case, counted in the figures below. Run in Chromium, Firefox and WebKit, one worker each: 53 passed in each engine.

| ID | Cases | Must fail if the requirement breaks |
| --- | --- | --- |
| COLOR-FIELD-001 | 6: (a) three hex spellings commit (loop), (b) a partial string reverts on blur, (c) a letter and a seventh digit are refused, (d) four-digit alpha hex | Invalid text is accepted, a partial string commits, or the alpha is mishandled |
| COLOR-FIELD-002 | 4: (a) clearing gives `null` not black, (b) reset to the default and to empty (hex), (b) reset to empty for an uncontrolled empty default, (c) empty channel submits nothing | Empty becomes black, or reset does not restore the default |
| COLOR-FIELD-003 | 5: (a) red, green and blue each change one channel (loop), (b) hue keeps saturation, lightness and alpha, (c) space change keeps the colour | A channel edit disturbs the others, or a space change alters the colour |
| COLOR-FIELD-004 | 8: (a) blur gives one request and one change, (b) Enter gives one commit and one submission, (c) keys step one hex value (loop of four), Home and End jump, (d) channel key step gives one request and one change | A commit repeats, a key steps twice, or Enter prevents submission |
| COLOR-FIELD-005 | 6: (a) wheel only with focus, (b) wheel disabled, disabled and read-only (loop of three), horizontal wheel, (c) a refused step keeps the colour and the text | The wheel steps when it should not, or a refused step changes the colour |
| COLOR-FIELD-006 | 3: (a) refused controlled edit shows the accepted colour, (b) host value during an edit replaces the text and the stale blur commits nothing, (c) controlled accept without a host update keeps the colour | A stale commit overwrites the host's colour, or a controlled accept changes the display |
| COLOR-FIELD-007 | 4: (a) hex submits the typed text, (b) required empty is `valueMissing`, (c) invalid puts the root in `invalid`, (d) channel submits the number | The submitted value is wrong, or required and invalid do not reach the form |
| COLOR-FIELD-008 | 4: (a) `data-channel` in each mode, (b) channel name as the default accessible name only when unlabelled, (c) hex has no default name, (d) hue without a space reports an error and stays unready | The wrong name is given, a label is overridden, or a bad configuration runs |
| COLOR-FIELD-009 | 2: (a) markup initialisation with owned attributes, (b) a property set before upgrade is applied | A part is not ready, or a property is lost |
| COLOR-FIELD-010 | 2: (a) a complete options snapshot removes stale options, (b) replacing the input reattaches and the new input commits | A stale option survives, or a replaced input does not work |
| COLOR-FIELD-011 | 2: (a) a refused controlled request, then an external value, emits no request, (b) the channel number follows the host value | The controlled value diverges from the display or the submitted text |
| COLOR-FIELD-012 | 2: (a) a field removed mid-edit emits nothing and a fresh field starts clean, (b) a reconnected element starts from its own options | A stale listener or a removed edit affects the new instance |
| COLOR-FIELD-013 | 2: (a) two fields keep their values and events, (b) destroy removes owned attributes and keeps a later host value | An attribute or value leaks between instances, or destroy removes a host value |
| COLOR-FIELD-014 | 3: (a) a sequence runs twice with the same result, (b) a reversed key sequence gives the reversed result, (c) a replaced fixture starts from its own state | State carries over between cases |

Total: 6 + 4 + 5 + 8 + 6 + 3 + 4 + 4 + 2 + 2 + 2 + 2 + 2 + 3 = **53**.

## 8. Source differences, proposals and evidence gaps

### 8.1 Source differences

- **SD-1** Hex edits are validated by a regex, so an eight-digit hex cannot be typed. The source does the same (`validate`, 190). Recorded here because a host can still set an alpha colour.
- **SD-2** Re-render after a step that lands on the accepted colour: the source re-formats the text only when the new object is the same reference (169-171). Keel re-renders whenever the step lands on the accepted colour. Effect on the user: none that I could find.
- **SD-3** Reset goes to the default, or to the colour present at attachment, using the source's `??` rule (196). The source treats an explicit `null` default the same way. Keel does too.
- **SD-4** Channel mode submits one hidden number (number-field N-01). The source also submits the visible text, because `useTextField.ts` 246 passes `name` to the visible input. Keel removes the visible name while attached.
- **SD-5** Channel mode edits go through number-field's parser, formatter and stepping, as the source does through `useNumberField`. Hex mode parses with the colour model. The colour model is a superset of the source's grammar (three, four, six and eight digit hex, `rgb()`, `hsl()`, `hsb()`), but the typed grammar is narrower (SD-1).
- **SD-6** Channel mode step announcements are not made (CF-02). Number-field announces on its accept path, which this family never reaches. Blur announcements still happen.
- **SD-7** A channel outside its colour space is a TypeError at attachment. The colour model would otherwise throw `ColorError('channel')` from `getChannelValue` (`src/internal/color.ts`). A hue, saturation or lightness channel with no `color-space` is also an error, because no default space is safe for it. I did not verify what the source does with that combination (E-2).
- **SD-8** The source `validate` callback is not provided (CF-04).
- **SD-9** Reset is observed in the next task (D-023). The source resets during form reset.
- **SD-10** Channel mode refuses the number controller's own reset request and lets the colour owner reset. Same result, one request.

### 8.2 Proposals

- **P-1** Number-field could expose its accept path (or an announce hook) so a composed family can announce its own accepted steps without a second announcer. This would close SD-6. It is another family's code, so I did not change it.

### 8.3 Evidence gaps

- **E-1** `useFormattedTextField`, `useNumberField`, `useScrollWheel`, `useFormReset` and `useKeyboard` were not re-read in this pass. Their behaviour is taken from the number-field contract, which cites them.
- **E-2** The source's own tests (`ColorField.test.tsx` and similar) were not read, so no edge case has been taken from them. The brief asks for this.
- **E-3** `useColor.ts` was not read. The rule that an unsupported string is refused (CF-05) is the brief's, not the source's, and I have not checked what the source does.
- **E-4** The source's `commitValidation` (on Enter and after an accepted step, `useColorField.ts` 138, `useColorFieldState.ts` 160, 173, 185) is not reproduced, because text-field exposes no commit-validation call. Validation display follows text-field's own rules.
- **E-5** Channel names come from `color-strings.ts` (en-US). Other locales are not ported here. This is color-swatch's CI-2 issue, not this family's.
- **E-6** Cancellation during repeated adjustment (brief, COLOR-FIELD-005) has no repeat to cancel: the source `ColorField` renders no steppers and key repeat is the browser's. The case covers a refused key step instead.
- **E-7** Blur announcements are not asserted, and step announcements in channel mode are not made (SD-6).
- **E-8** Touch-only behaviour is not covered. The spec uses `hasTouch` in the harness but asserts no touch path.

## Orchestrator review (revision 1)

- Accepted: CF-01 (channel mode composes number-field on the same root), CF-03/SD-4 (one hidden numeric value, number-field N-01), CF-04/SD-8, CF-05 (brief-governed TypeError for unsupported host colours), en-US channel names (colour-swatch CI-2).
- CF-02 accepted as a recorded source difference and evidence gap: channel-mode keyboard steps are not announced, because number-field exposes no announcement hook. Adding one is a number-field change, not done here.
