# ColorSlider implementation contract

Status: implemented by the `color-slider` worker on branch `comp/color-slider` (base `6d07129`). Nothing here is verified as a family: the orchestrator closes parity, and the three-engine run covers this family's own spec only.

Source: react-spectrum `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Brief: `docs/component-kit/components/color-slider.md`. Audit chapter: `docs/component-kit/reference/react-aria-audit.md`, "ColorSlider" (lines 607-616). Pinned files read in full: `ColorSlider.tsx`, `useColorSlider.ts`, `useColorSliderState.ts`, and for the thumb and group wiring `useSliderThumb.ts` and `useSlider.ts`.

## 1. Identity

- Tag: `ui-color-slider`. Behaviour: `attachColorSlider(root, options)` in `src/behaviours/color-slider/`. Element: `src/elements/color-slider.ts`. Owned part: `ColorSlider` (the host, `role=group`), with `track`, `thumb` (the native range input), and optional `label` and `output` parts.
- Closest integrated family: `slider`. I followed its gesture (`trackPointer`), its keyboard takeovers, its native `input` and `change` contract, its label click, its pre-upgrade handling and its structure-driven reattach. I did not reuse its controller (section 3, D-28).
- Also followed: `color-area` for the colour request, accept and commit protocol, the preview custom property, the form reset through the request protocol, and the root `aria-label` handling.
- Dependencies: `color-area` and `color-swatch` through the shared model `src/internal/color.ts`, reused and not forked. `slider` through its pure arithmetic `src/behaviours/slider/model.ts`, which that family's contract says a colour family may reuse. `form` through `observeFormReset` only; the slider has no validation options, so `attachField` is not used.

## 2. Anatomy and initialisation

```html
<ui-color-slider channel="hue" color-space="hsl" default-value="hsl(120, 50%, 50%)">
  <label data-ui-part="label" for="hue-t">Hue</label>
  <output data-ui-part="output"></output>
  <div data-ui-part="track">
    <svg width="200" height="20" aria-hidden="true"></svg>
    <input type="range" data-ui-part="thumb" id="hue-t" name="hue">
  </div>
</ui-color-slider>
```

The SVG gives the track a measurable size in the unstyled fixture (slider OD-17, accepted as A-6). The controller does not write it. Plain JavaScript: `attachColorSlider(root, { channel: 'hue', colorSpace: 'hsl', defaultValue: 'hsl(120, 50%, 50%)', onValueCommit: c => ... })`. The element sets the same options from `channel`, `color-space`, `value`, `default-value`, `orientation`, `disabled`, `name`, `form` and `locale`.

## 3. Decisions

"Source" gives the pinned file and line that Keel follows. "Brief" means the brief overrode the source.

1. **Colour input.** Strings and `Color` values go through the shared `normalizeColor`. An unsupported string throws `ColorError`, and the element stays `data-ui-ready="false"` with the error reported (`useColorSliderState.ts` 59-70; `color.ts` `parseColor`).
2. **Channel is required.** `channel` must be a colour channel name. A channel outside the colour's space throws the colour model's own `ColorError` (`useColorSliderState.ts` 106 reads the channel range from the colour).
3. **Colour space.** With `colorSpace`, the colour is converted before the channel is read; without it the colour keeps its own space (`useColorSliderState.ts` 77-87).
4. **Value or default.** With no `value` and no `defaultValue`, attachment throws. Nothing invents a default (`useColorSliderState.ts` 61-63; brief). `value` makes the slider controlled. `defaultValue` is the reset target and the thumb's `value` attribute. With no `defaultValue`, the default is the colour at attachment, and an update keeps it (`useColorSliderState.ts` 81-87).
5. **Range and step.** Minimum, maximum and step come from the channel's range in the colour model, not from any Slider min or max option (`useColorSliderState.ts` 89-94; brief). The page size is the channel's own `pageSize` (red 17, hue 15, percentage channels 10, alpha 0.1), not the slider's tenth-of-span rule. Values are snapped to the step, so a midpoint such as red's 127.5 becomes 128 (`snapValueToStep`, `../slider/model.ts`).
6. **Display colour and preview.** Hue previews `hsl(h, 100%, 50%)`. Red, green, blue, saturation, lightness and brightness preview the colour with alpha forced to 1. Alpha previews the colour itself, so its transparency is kept (`useColorSliderState.ts` 113-130; brief). The preview is written as one custom property, `--ui-color-slider-preview` (colour-area D-2).
7. **Value text.** The thumb's `aria-valuetext` is the formatted channel value, followed by `, ` and the hue name for hue, the colour name for red, green, blue, saturation, lightness and brightness, and nothing for alpha. The base text is `getThumbValueLabel` (`useColorSliderState.ts` 131-133; `useSliderThumb.ts` 295), and the suffix is `useColorSlider.ts` 131-137.
8. **Group name.** With no `label` part, no host `aria-label` and no host `aria-labelledby`, the root's `aria-label` is the channel name. Otherwise the root takes the host's name. The thumb's `aria-labelledby` is the root's ID, or the label's ID when a label part exists, plus the thumb's own ID when the thumb has an `aria-label` (`useColorSlider.ts` 63-66; `useSlider.ts` 216-217; `useSliderThumb.ts` 123; `ColorSlider.tsx` 74-75).
9. **Root `aria-label` observed.** The controller reads the root's `aria-label` to tell the host's value from its own write, as colour-area decision 19 does. This uses the colour-swatch CI-4 exception for a second family. It is listed as a decision for the orchestrator (section 8).
10. **Label text.** The label is the host's `label` part. The source renders the channel name as the label's text (`ColorSlider.tsx` 110), but the brief's markup has host-authored text, so Keel writes none. Recorded as SD-4.
11. **Output.** The `output` part shows `formatChannelValue` (`useColorSliderState.ts` 134-136). Its `for` names the thumb through `life.tokens` (decision D-068, slider OD-13). `aria-live="off"`, as the slider writes it.
12. **Request and accept.** Every proposed change emits a cancelable `ui-value-request` with `{value: Color, reason, originalEvent?}`. A listener that calls `preventDefault()` (or returns `false`) rejects it. An uncontrolled accepted change emits `ui-value-change` with `{value, reason}`. A controlled one waits for the host's next `value`. Accepted changes never follow from `update()` (`useColorSliderState.ts` 95-105, via `useControlledState`; colour-area decisions 4-6).
13. **Commit.** `ui-value-commit` fires once per adjustment with the accepted colour and its reason, or `cancel`. The source's `onChangeEnd` builds its colour from the slider's end value, which is the last proposed one (`useColorSliderState.ts` 98-103); Keel reports the accepted one, because a request can be rejected (colour-area SD-B, recorded as SD-5 here).
14. **One channel edits.** A proposed value is written into the configured colour with `withChannelValue`, so every other channel and alpha survive (`useColorSliderState.ts` 96 and 101).
15. **Pointer press.** A press on the thumb starts a session without moving the value. A press on the track proposes the value under the press, and the thumb is then captured (slider 6.3; `useSlider.ts` track handling). Modified and non-primary mouse presses are ignored. A press on the thumb always calls `preventDefault()`, so the native range drag does not start (slider A-R2-4).
16. **Pointer movement.** Each sample adds its movement, divided by the track size, to the thumb's own fraction. Horizontal LTR moves right to increase; RTL and vertical are reversed (`movementFraction`, `../slider/model.ts`; slider 6.3).
17. **Keyboard.** Shift with any arrow, PageUp and PageDown step by the channel's page size. Left and Right in RTL step by one step in every engine (slider A-R2-3). Plain arrows, Home and End stay native. A native step is closed by its `change` or by the key's release, so one keystroke gives one commit (slider 6.2; decision D-069).
18. **Native events.** A trusted `input` on the thumb becomes a request with reason `native` (or `keyboard` after a key). A script-made change dispatches `input` per accepted change and one `change` at the end, only when the value changed (slider A-3).
19. **Cancel during a drag.** A channel, colour space or disabled change ends a session in progress as `cancel` before the new configuration applies. A value-only update reconciles without ending it. A stale pointer sample then finds no session and does nothing. The brief's HOST_CHANNEL and HOST_SPACE rule; the disabled case follows slider A-4.
20. **Pointer cancel.** The controller captures the pointer that the gesture tracks, and `pointercancel` or lost capture for that pointer ends the session as `cancel`. The test records the captured ID from `gotpointercapture` and does not use a fixed ID (colour-area COLOR-AREA-005).
21. **Form reset.** A form reset proposes the default channel value as a request with reason `reset`, after the browser has restored the input. The reconciliation runs in a task after the reset (`observeFormReset`; slider A-R2-2 and D-023). During a session it waits for the release.
22. **Form association.** The native input takes `name` and `form` only when the options define them, and removes them otherwise. A disabled slider is excluded from submission by the browser (source `useSliderThumb.ts` 291-293).
23. **Disabled.** Disabled blocks presses and keys and sets `disabled` on the thumb. Each of root, track, output and thumb carries the `disabled` state token. The controller writes the native `disabled` only while disabled, and removes it only if its own write is still there (slider OD-11).
24. **Dragging projection.** `data-ui-dragging="true"` on the thumb while a session runs. The extension already exists (decision D-069; `STATE_EXTENSIONS`).
25. **Structure.** The track, thumb, label and output are structure. Replacing any of them reattaches (`structure()` in the element). A value, option or disabled change reconciles without reattaching.
26. **No preservation.** An uncontrolled colour is not kept across a disconnect or reattach. The source resets when it unmounts (colour-area decision 28).
27. **Gradient not written.** The source's track gradient (`useColorSlider.ts` 88-127) is appearance and is not written (shared rules; colour-area ruling a). Recorded as SD-1.
28. **Reuse.** Colour values come from `src/internal/color.ts`. The slider's pure arithmetic comes from `src/behaviours/slider/model.ts`. The interaction owner is a new single-thumb machine, not `slider/machine.ts`, for two reasons. That machine computes page steps from the slider span, and it cannot cancel a session on a channel change. Recorded as a decision for the orchestrator (section 8).
29. **Locale.** The channel names, the value text and the colour names come from the colour model, which carries every source locale (`color-strings.ts`). Only `en-US` is exercised by this family's spec (section 8).
30. **Commands.** There are no family commands. `update()` is the host path. The source's `ColorSliderState.setValue` is a state method, not a component prop, and is not exposed (framework-only).

## 4. API mapping

| Source member | Keel |
| --- | --- |
| `channel` (required) | option `channel`; attribute `channel` (enumerated) |
| `colorSpace` | option `colorSpace`; attribute `color-space` (enumerated) |
| `value`, `defaultValue` | options `value`, `defaultValue`; attributes `value`, `default-value`. Controlled while `value` is defined. |
| `onChange(Color)` | `ui-value-request` (cancelable), `ui-value-change` (uncontrolled, after acceptance) |
| `onChangeEnd(Color)` | `ui-value-commit` with the release reason or `cancel` (decision 13) |
| `orientation` | option and attribute `orientation`; `data-ui-orientation` on root, track, output and thumb (`data-orientation` in the source) |
| `isDisabled` | option and attribute `disabled`; `disabled` token on root, track, output and thumb |
| `name`, `form` | options and attributes `name`, `form`; written on the thumb only when defined |
| `locale` | option and attribute `locale`; otherwise the nearest `lang` |
| `minValue`, `maxValue`, `step`, `pageSize` | not options (`Omit` in the source); channel range and page size (decision 5) |
| `aria-label`, `aria-labelledby`, `aria-describedby` | host input; group name composed by the controller (decision 8); describedby mirrored to the thumb token list |
| `label` (`LabelContext`) | host `label` part; text not written (SD-4) |
| `ColorSliderState.value`, `getDisplayColor`, `getThumbValueLabel`, `getFormattedValue` | accepted colour, preview custom property, value text, output text |
| `ColorSliderState.isDragging`, `step`, `pageSize` | `data-ui-dragging`; the handle's `dragging` getter; the channel range |
| `ColorSliderState.setValue` | not exposed (decision 30) |
| `ColorSliderRenderProps`, `className`, `style`, `children`, `render`, `slot` | framework-only; not implemented |
| `GlobalDOMAttributes`, `DOMProps` | native host attributes |

## 5. State machine

One interaction owner per attachment: `colorSliderMachine` in `machine.ts`, states `idle`, `pointer` and `stopped`. It holds channel numbers, not colours. The controller keeps the colour they belong to, so each transition has one authority.

| From | Event | To | Effects and guard |
| --- | --- | --- | --- |
| idle | POINTER_DOWN (thumb or track) | pointer | ignored when button is not primary, a mouse press has a modifier, or the slider is disabled; track press proposes; prevent; focus; capture |
| idle | KEYDOWN (takeover) | idle | request then end `keyboard`; at a bound, end without a request |
| idle | KEYDOWN (native) | idle | records the pending key; no effect |
| idle | KEYUP, NATIVE_CHANGE | idle | end `keyboard` or `native` when a key or native step is pending |
| idle | NATIVE_INPUT | idle | request with `native` or `keyboard` when the settled value changed |
| idle | REQUESTED | idle | accept (uncontrolled) or await the host (controlled); end when `endAfter` |
| idle | RESET | idle | request the default, or ignore when already equal |
| idle | OPTIONS, REFRESH | idle | reconcile; `inputFor` when an awaited value arrived differently |
| idle | POINTER_UP, POINTER_CANCEL | idle | ignored (no session) |
| idle | CANCEL | idle | ignored (no session) |
| pointer | POINTER_SAMPLE | pointer | request when the settled value changed; ignored for another pointer |
| pointer | POINTER_UP | idle | release; end with the pointer reason; deferred reset runs |
| pointer | POINTER_CANCEL | idle | release; end `cancel` |
| pointer | CANCEL | idle | release; end `cancel` (channel, space or disabled change) |
| pointer | OPTIONS (disabled) | idle | release; end `cancel` |
| pointer | POINTER_DOWN | pointer | ignored (a session is already running) |
| pointer | KEYDOWN | pointer | takeover steps only; no new session |
| pointer | RESET | pointer | deferred until release |
| any | DESTROY | stopped | release; destroy; stop the owner |
| stopped | any | stopped | ignored |

Lifecycle, which the element base drives: attach (lifetime, parts, owner, listeners, projection); update (`update()` derives first; a refused snapshot throws before anything changes; a channel, space or disabled change sends CANCEL, then OPTIONS); refresh (rescan, same identities, REFRESH); disconnect (DESTROY, no commit: slider OD-7); reconnect (a new attachment, no preserved value); destroy (idempotent, DESTROY once). Adoption is not applicable: nothing is preserved (decision 26).

## 6. Ownership

| Node | Attribute or style | Written when | Restored on destroy |
| --- | --- | --- | --- |
| host | `data-ui-root="color-slider"` | attach | yes (lifetime) |
| host | `role="group"` | only when absent | yes |
| host | `aria-label` (channel name) | no label part, no host name, no host labelledby | yes, to the host's latest value |
| host | `aria-labelledby` (label or root ID tokens) | label part present or root has an ID | yes (tokens) |
| host | `id` (generated `ui-color-slider-n`) | root has no ID and no label part | yes |
| host | `data-ui-orientation`, `data-ui-ready`, `data-ui-state="disabled"` | projection, element lifecycle | yes |
| thumb | `min`, `max`, `step`, `value` attributes | projection | yes |
| thumb | `value` property | projection (form value) | no: not an attribute |
| thumb | `aria-orientation`, `aria-valuetext`, `aria-labelledby`, `aria-describedby` | projection | yes (tokens for the two list attributes) |
| thumb | `id` (generated) | no ID | yes |
| thumb | `disabled` | only while disabled | yes; a host `disabled` is never removed |
| thumb | `name`, `form` | only when the option is defined | yes |
| thumb | `data-ui-dragging`, `data-ui-state` | projection | yes |
| track | `data-ui-orientation`, `data-ui-state` | projection | yes |
| track | `position: relative`, `touch-action: none` | attach | yes (style) |
| thumb | `position`, `left` or `top`, `transform`, `touch-action`, `--ui-color-slider-preview` | projection | yes (style) |
| output | `for` (tokens), `aria-live="off"`, `data-ui-orientation`, `data-ui-state` | projection | yes |
| label | `id` (generated) | no ID | yes |

Style properties: `position`, `left`, `top`, `transform`, `touch-action` and the one custom property. Nothing else: no background, gradient, colour, font or forced-colour rule. Restores are conditional on the last write still being present.

## 7. Acceptance matrix

Total: **70 cases** in `tests/browser/color-slider.spec.js`. Every title starts with its requirement ID. Chromium, Firefox and WebKit each pass 70 of 70, run one worker each. A mutation check (page size ignored, and no cancel on a channel change) turned 24 cases red, so the matrix can fail.

| ID | Cases | Coverage |
| --- | --- | --- |
| COLOR-SLIDER-001 | 16 | Each of the eight channels: range, step, value, output and accessible text (8). Each channel at its lower, upper and midpoint values, with the midpoint snapped (8). |
| COLOR-SLIDER-002 | 10 | Each channel of rgb, hsl and hsb, with alpha: one page step keeps every other channel and alpha. |
| COLOR-SLIDER-003 | 8 | LTR Shift+Arrow page steps and the text against the output; RTL arrows and RTL Shift+Arrow; vertical Shift+Arrow; LTR pointer at 0.25 and 0.8; vertical pointer; RTL pointer. |
| COLOR-SLIDER-004 | 3 | Channel and colour space replaced mid-drag: one `cancel` commit, no later move; a `pointercancel` on the captured pointer. |
| COLOR-SLIDER-005 | 3 | Controlled refusal restores the value and commits once; disabled ignores presses; an external value replacement emits nothing. |
| COLOR-SLIDER-006 | 2 | Submitted value, reset to the default with a `reset` change, disabled exclusion; a form association to an external form. |
| COLOR-SLIDER-007 | 6 | Preview custom property for hue, saturation, lightness, brightness, red and alpha, against the model. |
| COLOR-SLIDER-008 | 6 | Complete markup ready with relationships and no owned stylesheet; no label (channel name); host name; label click focuses the thumb; a value set before upgrade; invalid structure reported and unready. |
| COLOR-SLIDER-009 | 4 | A complete options snapshot clears stale disabled and name; a nested colour slider keeps its own thumb, value and events; one keystroke is one request, one change, one commit; an output part replaced reattaches. |
| COLOR-SLIDER-010 | 8 | Each controlled channel: one request refused, the next accepted by the host in the same handler, no change from a request, submission agrees. |
| COLOR-SLIDER-011 | 1 | Disconnect mid-drag and reconnect: no session, the old press emits nothing, the value does not move. |
| COLOR-SLIDER-012 | 2 | Two instances keep values, identities and events apart; destroy restores owned attributes and a later host name survives. |
| COLOR-SLIDER-013 | 1 | Three configurations run forward and reverse, twice, each returning to the released baseline. |

Variants are loops: channels (8), spaces (3), fractions (2), change kinds (2), and the controlled channels (8). Expected values come from the colour model (the colour-swatch build re-exports it), not from the controller's code.

## 8. Source differences, decisions and evidence gaps

Source differences (recorded for the orchestrator to classify; none is user-approved):

- **SD-1.** No track gradient (`useColorSlider.ts` 88-127); the visible surface is the host's (shared rules; colour-area ruling a).
- **SD-2.** No `forced-color-adjust`, no `background` on the thumb; the preview is `--ui-color-slider-preview` (colour-area D-2 and SD-G).
- **SD-3.** The native range input is the visible handle, with no visually hidden input inside a styled thumb (`useColorSlider.ts` 139-146). Host CSS styles it (slider OD-2).
- **SD-4.** The label text is host-authored. The source renders the channel name as text (`ColorSlider.tsx` 110). The group name is still the channel name when no label is given.
- **SD-5.** `ui-value-commit` carries the accepted colour, not the last proposed one (colour-area SD-B).
- **SD-6.** A channel, space or disabled change ends a drag as `cancel`. The source has no rule for this; the brief requires it.
- **SD-7.** Page size is the channel's own `pageSize`, not the slider's tenth-of-span rule. The source does the same: its state returns the channel's `pageSize` (`useColorSliderState.ts` 106 and 138).
- **SD-8.** The thumb's `disabled` is written only while the slider is disabled, and removed only if the controller's write remains (slider OD-11).

Decisions for the orchestrator (not source differences):

- **OD-A.** The root's `aria-label` is observed, as colour-area decision 19 and colour-swatch CI-4 do. The colour-swatch approval (A-4) names that family only; please record colour-slider as a second user of that narrow exception.
- **OD-B.** The controller imports `src/behaviours/slider/model.ts` (the slider's arithmetic, which that family says a colour family may reuse) and `src/internal/color.ts`. It does not import `slider/machine.ts`, for the reasons in decision 28. Please confirm.
- **OD-C.** No shared file changed. Package `exports` entries for `./behaviours/color-slider` and `./elements/color-slider` are for the orchestrator (conventions section 2).

Evidence gaps (not tested or not verified in this phase):

- The gradient, visual parity and forced colours are not verified (SD-1, SD-2).
- Locales other than `en-US` are not exercised by this spec. The colour names and channel names come from the shared model, which the colour-swatch spec covers.
- Touch and pen pointers: the spec presses with the mouse. The `touch` and `pen` reasons follow the slider's rule but are not exercised.
- Vertical RTL pointer; Home and End (native, not asserted); hover and focus-visible pseudo-classes (native).
- `aria-describedby` pass-through to the thumb is implemented but not asserted.
- A nested composition is one case (an outer track containing an inner slider). Deeper nesting and two instances in a shared form are not tested.
- No React adapter, by the brief.
- `npm run check` was not run, as instructed; the other families' specs were not run.

## Orchestrator review (revision 1)

- Accepted: colour-slider is a second user of the colour-swatch CI-4 two-way `aria-label` exception; reuse of `slider/model.ts` and `internal/color.ts` without the slider machine (channel page size and mid-drag cancel differ); SD-6 (brief-governed cancel on a configuration change); SD-4; SD-1 and SD-2 (no gradient; `--ui-color-slider-preview`, as colour-area D-2).
