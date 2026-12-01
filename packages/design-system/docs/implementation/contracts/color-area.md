# ColorArea implementation contract

Status: implemented by the `color-area` worker on branch `comp/color-area` (base `a76006c`). Decisions D-1 to D-5 are the orchestrator's rulings, applied as written. Nothing here is verified as a family; the orchestrator closes parity.

Source: react-spectrum `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Brief: `docs/component-kit/components/color-area.md`. Audit chapter: `docs/component-kit/reference/react-aria-audit.md`, "Colour controls" (lines 587-606).

## 1. Identity

- Tag: `ui-color-area`. Behaviour: `attachColorArea(root, options)` in `src/behaviours/color-area/`. Element: `src/elements/color-area.ts`.
- Owned parts: `ColorArea` (the host element, `role=group`) and `ColorThumb` (`data-ui-part="thumb"`). Also the pointer surface `data-ui-part="area"` and two native range inputs, `x-input` and `y-input`.
- Closest integrated family: `slider`. I followed its lifecycle (`UiElement`, `lifetime`, `createOwner`/`defineMachine`, `trackPointer`, `observeFormReset`) and its test layout.
- Dependencies: `colour-swatch` through its shared model `src/internal/color.ts` (reused, not forked, including the approved differences SD-1 to SD-14). `form` through native submission and reset only: the area has no validation options, so `attachField` is not used.

## 2. Anatomy and initialisation

```html
<ui-color-area aria-label="Choose colour" value="#808080">
  <div data-ui-part="area">
    <svg width="200" height="200" aria-hidden="true"></svg>   <!-- in-flow size only (D-1) -->
    <input type="range" data-ui-part="x-input" name="a">
    <input type="range" data-ui-part="y-input" name="b">
    <span data-ui-part="thumb"></span>
  </div>
</ui-color-area>
```

The area part is the pointer surface and the reference rectangle. Both inputs and the thumb sit inside it. The source nests the inputs inside its thumb; the brief's markup is followed here (recorded difference SD-A).

Plain JavaScript: `attachColorArea(root, { defaultValue: '#808080', colorSpace: 'hsl', onValueCommit: c => ... })`. The element sets the same options from attributes: `value`, `default-value`, `color-space`, `x-channel`, `y-channel`, `x-name`, `y-name`, `form`, `disabled`, `locale`.

## 3. Decisions

Each decision names what Keel does and the source line it follows. "Brief" means the brief or a ruling overrode the source.

1. **Colour values.** Strings go through the shared `parseColor`; an unsupported string throws `ColorError`, and the element stays `data-ui-ready="false"` with the error reported (`useColorAreaState.ts` 113-121 for the default; `color.ts` 678-716 for parsing). The default is white, `#ffffff`.
2. **Controlled or uncontrolled.** Controlled while `value` is defined; `update()` cannot switch mode (conventions section 4).
3. **Colour space and axes.** The colour is converted to `colorSpace` when one is given (`useColorAreaState.ts` 131-133). Axes come from the shared `getColorSpaceAxes`, which is the same default as `Color.ts` 130-137: the first channel other than the other explicit axis, then the first remaining. Duplicate or foreign channels throw (SD-4 of colour-swatch).
4. **Proposals and requests.** Every proposed change emits a cancelable `ui-value-request` with `{value, reason, originalEvent?}`. A listener that calls `preventDefault()` (or returns false) rejects it, and the display is restored (`color-area.ts` element `emit`). A proposal that leaves the colour unchanged emits nothing (`useColorAreaState.ts` 155-168 returns early for an unchanged channel).
5. **Uncontrolled acceptance.** An accepted change sets the colour, projects the DOM and emits `ui-value-change` (`{value, reason}`). Accepted changes never follow from `update()`.
6. **Controlled acceptance.** The display stays at the host's value until the host sets `value`. An accepted request emits no `ui-value-change`; the host observes `ui-value-request`. The source behaves the same (`useControlledState` calls `onChange` and keeps the controlled value).
7. **Commit.** `ui-value-commit` fires once per adjustment session, with `reason` set to the release reason (`pointer`, `touch`, `pen`, `keyboard`) or `cancel`. It carries the accepted colour. The source's `onChangeEnd` carries its last proposed colour (`useColorAreaState.ts` 228-237); Keel reports the accepted one, because requests can be rejected. Recorded as SD-B.
8. **Area press.** A press on the area moves the thumb to the pointer. The coordinates are the area rectangle, mirrored under RTL, and the press is ignored if it lies outside it (`useColorArea.ts` 288-315). The source's rectangle is the root container; Keel uses the area part.
9. **Thumb press.** A press on the thumb starts a session without moving the thumb (`useColorArea.ts` 255-268).
10. **Pointer filter.** A mouse press that is not the primary button, or has Alt, Ctrl or Meta held, is ignored (`useColorArea.ts` 349-357).
11. **Drag geometry.** The session starts from the thumb's own fraction. Each later sample adds its pixel delta divided by the area size, with the sign flipped under RTL (`useColorArea.ts` 212-214). The first sample only sets the origin.
12. **Press suppression.** A pointerdown inside the area is `preventDefault()`ed so the browser does not start a native range drag. The source hides its inputs instead (SD-C).
13. **Keys.** Arrow keys move the channel by its step; Shift uses the page step when it is larger (`useColorArea.ts` 193-196). PageUp and PageDown move Y by the page step; Home and End move X by the page step, mirrored under RTL (`useColorArea.ts` 123-167). Arrow keys ignore modifiers (`useMove` 238-260). Page and Home/End keys match only unmodified keys (`createKeyboardShortcutHandler.ts` 194-216); other keys stay native.
14. **Key commit.** Every key is its own session: start, step, commit. The source ends an arrow move on the same keydown (`useMove` 232-236) and ends a shortcut step immediately (`useColorArea.ts` 114-121). So one keystroke gives one commit.
15. **Focus.** A key focuses the input for its axis (horizontal arrows and Home/End: x; vertical arrows and PageUp/PageDown: y). A pointer session ends by focusing the last focused input, defaulting to x (`useColorArea.ts` 220-221, 274, 333).
16. **Unfocused input.** The x input is focusable unless focus is on y; the y input has `tabindex="-1"` unless focus is on y. The unfocused input is `aria-hidden="true"` unless a key changed the value (`useColorArea.ts` 555-564 and 584-591, ported exactly).
17. **Native input events.** A trusted `input` event on either range input becomes a request with reason `native` and no session, so no commit (`useColorArea.ts` 427-435).
18. **Form reset.** A form reset proposes the default colour with reason `reset`, after the browser has restored the inputs (`useFormReset`, `useColorArea.ts` 104; `field.ts` `observeFormReset`).
19. **Accessible names.** When the host gives the root an `aria-label`, the controller writes the group name `{aria-label}, Color picker` (`en-US.json`; `useColorArea.ts` 499-505). Without a host label, nothing is written on desktop, as in the source. The root's `aria-label` is host input and controller output, as colour-swatch CI-4 approves. The controller keeps the host's value, and a value that differs from its last write is a new host value. Destroy restores the host's latest value (`life.restoreAttrs`; `projectGroupLabel` in `index.ts`). An input without its own label takes `Color picker`, or `{host label}, Color picker`, from the same host value (`useColorArea.ts` 477-497).
20. **Value text.** `aria-valuetext` follows `useColorArea.ts` 440-463. Right after an input-driven change it names only that channel; otherwise it names the input's channel, the other edited channel and the fixed channel, then the colour name.
21. **Roles.** The root gets `role="group"` when it has none. The thumb gets `role="presentation"` (`useColorArea.ts` 527-537).
22. **Disabled.** Disabled ignores presses and keys, sets the native `disabled` on both inputs, and projects `disabled` on the root and thumb (`useColorArea.ts` 344-345, 381-382, 551, 580).
23. **Configuration change during a session.** A change to `colorSpace`, `xChannel`, `yChannel` or `disabled` ends the session with commit reason `cancel` before the new configuration is applied. A value-only update reconciles without ending it (brief: "channel or configuration replacement during dragging").
24. **Refused updates.** A snapshot the model rejects throws from `update()` before anything changes (conventions section 4).
25. **Thumb placement.** `left` and `top` are percentages of the area, with the x fraction mirrored under RTL, and `translate(-50%, -50%)` (`useColorAreaGradient.ts` 118-144). This is functional geometry, listed in section 6.
26. **Preview (D-2).** The thumb keeps its opaque preview in the custom property `--ui-color-area-preview`, set to the alpha-1 colour string. No background colour is written. The shared model serialises an RGB colour as `rgba(r, g, b, 1)` (`color.ts` 375-383), so the preview has that form. Source: `ColorThumb.tsx` writes `backgroundColor` from `getDisplayColor()`.
27. **Dragging projection.** `data-ui-dragging="true"` on the thumb while a session is active. The extension already exists for the slider thumb (`STATE_EXTENSIONS`).
28. **No preservation.** The accepted colour is not kept across a disconnect or reattach, because the source resets when unmounted.
29. **Gradient (D-1, ruling a).** The source's gradient background (`useColorAreaGradient.ts` 61-116) is not written. shared-rules line 17 places a colour gradient outside this phase. This is a difference (SD-E) and an evidence gap (section 8). A host theme supplies the visible surface.
30. **Pointer geometry (D-1).** The fixture carries an in-flow `<svg width height aria-hidden="true">` inside the area, sized by its attributes. That is content, not style, following slider's OD-17.
31. **Hidden inputs (D-3).** The source makes its inputs visually hidden with opacity and pointer-events styles (`useColorArea.ts` 509-516). Keel writes none of them, because the inputs are host markup beside the thumb. Recorded as SD-F; the styles belong to host CSS.
32. **Forced colours.** `forced-color-adjust` is appearance and is not written (`useColorAreaGradient.ts` 124).
33. **Locales.** English strings only, from the pinned `en-US.json`. Other locales are an evidence gap.
34. **Mobile.** The source's iOS and Android branch (`useColorArea.ts` 437, 504, 555, 584) is not implemented. Desktop rules apply; evidence gap.

## 4. API mapping

| Source member | Keel |
| --- | --- |
| `value`, `defaultValue` | option `value` / `defaultValue`; attributes `value` / `default-value`. Controlled while `value` is defined. |
| `colorSpace`, `xChannel`, `yChannel` | options; attributes `color-space`, `x-channel`, `y-channel` (enumerated). |
| `onChange(Color)` | `ui-value-request` (cancelable) and `ui-value-change` (uncontrolled, after acceptance). |
| `onChangeEnd(Color)` | `ui-value-commit`, with the release reason or `cancel`. |
| `isDisabled` | option and attribute `disabled`; projected token `disabled`. |
| `xName`, `yName`, `form` | options and attributes `x-name`, `y-name`, `form`; written only when defined. |
| `aria-label` | host input and controller output: the composed group name (CI-4, decision 19). |
| `aria-describedby`, `aria-details` | host attributes, not written by the controller. |
| `locale`, `dir` | option and attribute `locale`; direction is read from the root. |
| `ColorAreaState.getDisplayColor()` | the preview property (decision 26). |
| `ColorThumb.isDragging`, `isHovered`, `isFocused`, `isFocusVisible` | `data-ui-dragging`; hover and focus stay native pseudo-classes. |
| `ColorAreaRenderProps`, `ColorThumbRenderProps`, `className`, `style`, `render`, `slot` | framework-only; not implemented. |
| `GlobalDOMAttributes`, `DOMProps` | native host attributes. |

## 5. State machine

One owner per attachment, `colorAreaMachine` in `machine.ts`. Its states are `idle`, `dragging` and `stopped`. The owner holds the session and a generation; the accepted colour lives in the controller, so each transition has one authority.

| From | Event | To | Effects |
| --- | --- | --- | --- |
| idle | START (pointer) | dragging | track the pointer on the area (`trackPointer` in a child scope) |
| idle | START (key) | dragging | none; END follows in the same handler |
| dragging | END(reason) | idle | release the tracking scope; commit with `reason` |
| dragging | CANCEL | idle | release; commit with reason `cancel` |
| idle | END or CANCEL | idle | ignored (no session) |
| dragging | START | dragging | ignored (a session is already running) |
| any | DESTROY | stopped | release; stop the owner; destroy the lifetime |
| stopped | START, END, CANCEL | stopped | ignored |

Pointer moves are not transitions. The tracker's callback runs only while the owner is `dragging` and the session is live; late samples are ignored. Configuration changes send CANCEL before they apply. The element's lifecycle machine (`base.ts`) handles connect, mutation probing, attach, failure and disconnect, and sends DESTROY on disconnect.

## 6. Ownership

| Node | Attribute or style | Written when | Restored on destroy |
| --- | --- | --- | --- |
| host | `data-ui-root` | attach | yes (lifetime) |
| host | `role="group"` | only when absent | yes |
| host | `aria-label` (composed `{label}, Color picker`) | only when the host gives a label (CI-4) | yes, to the host's latest value |
| host | `data-ui-ready`, `data-ui-state="disabled"` | element lifecycle, projection | yes |
| area | `position: relative`, `touch-action: none` | attach | yes (style) |
| thumb | `position: absolute`, `left`, `top`, `transform: translate(-50%, -50%)`, `touch-action: none` | projection | yes (style) |
| thumb | `--ui-color-area-preview` | projection (D-2) | yes (style) |
| thumb | `role="presentation"`, `data-ui-dragging`, `data-ui-state` | projection | yes |
| x-input, y-input | `min`, `max`, `step`, `value` attributes | projection | yes |
| x-input, y-input | `aria-valuetext`, `aria-orientation`, `aria-roledescription` | projection | yes |
| x-input, y-input | `value` property | projection (form value) | no: it is not an attribute, so it keeps the last accepted value after destroy |
| x-input, y-input | `tabindex`, `aria-hidden` | projection (decision 16) | yes |
| x-input, y-input | `disabled` | only while disabled | yes |
| x-input, y-input | `name`, `form` | only when the option is defined | yes |
| x-input, y-input | `aria-label` | only when the host gave no label | yes |

Style properties: `position`, `left`, `top`, `transform`, `touch-action` on the area and thumb, and the custom property on the thumb. Nothing else. `restoreAttrs` and `restoreStyles` run only when the current value still equals the last write (`controller.ts`).

## 7. Acceptance matrix

Total: 44 cases in `tests/browser/color-area.spec.js`. Every title starts with its requirement ID. Chromium, Firefox and WebKit each pass 44 of 44.

| ID | Cases | Coverage |
| --- | --- | --- |
| COLOR-AREA-001 | 4 | Loops of six ordered pairs for rgb, hsl and hsb (3 cases); rejection of duplicate, foreign and unsupported configuration (1 case, three configurations, three reported errors). |
| COLOR-AREA-002 | 6 | Four corners with the model value from the delivered coordinate; a drag past two diagonal boundaries clamps; the centre. |
| COLOR-AREA-003 | 8 | Each key (arrows, page keys, Home, End) moves its channel by its model step, keeps the other channel, preview is opaque, one commit `keyboard`. |
| COLOR-AREA-004 | 2 | RTL: ArrowRight decreases red and the thumb is mirrored; a press at the physical left edge maps through the RTL model. |
| COLOR-AREA-005 | 3 | Disabled ignores presses and keys; pointer cancel commits once as `cancel` and stops later moves; disconnect mid-drag emits no commit afterwards. |
| COLOR-AREA-006 | 3 | Controlled rejection keeps the host value; a value applied inside a request is shown, and a later options update emits no request; replacing `colorSpace` mid-drag cancels the session. |
| COLOR-AREA-007 | 2 | A drag gives several changes and one `pointer` commit; a cancelled drag gives one `cancel` commit and no later commit. |
| COLOR-AREA-008 | 4 | `x-name` and `y-name` submit through FormData; an external form via `form`; disabled submits nothing; reset restores the default in the submitted values. |
| COLOR-AREA-009 | 2 | The thumb preview is opaque and not the value's alpha; `data-ui-dragging` is present only while pressed. |
| COLOR-AREA-010 | 4 | Complete markup is ready with the source roles and composed names; a value assigned before upgrade is recovered; the composed group label, and no label on desktop without one; a host change to the label is recomposed and destroy restores the host's latest value. |
| COLOR-AREA-011 | 2 | A complete options snapshot clears stale disabled state (after the attribute is removed); one key gives one request and one change. |
| COLOR-AREA-012 | 1 | One request rejected, the next accepted by the host synchronously; the committed value, the DOM and the submitted values agree. |
| COLOR-AREA-013 | 1 | Disconnect and reconnect during a drag: ready, no session, no commit from the old press. |
| COLOR-AREA-014 | 1 | Two instances keep independent values and names. |
| COLOR-AREA-015 | 1 | The same markup in forward and reverse order returns each time to the recorded baseline; resources are checked at each unmount. |

Requirement coverage by owner: area, thumb, inputs, events, form, lifecycle and state are each exercised. Pointer assertions compare against the coordinates the browser delivered, mapped through the model, because Firefox and WebKit round pointer coordinates differently from Chromium.

## 8. Source differences and evidence gaps

Differences (each approved or ruled by the orchestrator, or recorded for the orchestrator to classify):

- **SD-A.** Inputs sit beside the thumb, following the brief's markup, not inside the thumb.
- **SD-B.** `ui-value-commit` carries the accepted colour, not the last proposed one, because requests can be rejected.
- **SD-C.** A press in the area is cancelled with `preventDefault()`; the source hides its inputs.
- **SD-E.** No gradient background (D-1, ruling a).
- **SD-F.** No visually hidden styles on the inputs (D-3).
- **SD-G.** No `forced-color-adjust`, and no `background-color` on the thumb (D-2).
- **SD-H.** The thumb preview is a custom property, not `backgroundColor` (D-2).

Evidence gaps (not tested, or not verified in this phase):

- A visible colour surface: the gradient is the host's responsibility (SD-E). Visual parity is not verified.
- Resize of the area during a drag (source behaviour in `useColorArea.ts` 190): not tested.
- Nested composition (a colour area inside another component's part) and a second, separate lost-capture case: not tested.
- Mobile behaviour (source lines 437, 504, 555, 584): not implemented.
- Locales other than `en-US`: not ported.
- Hover and focus-visible on the thumb: native pseudo-classes, not asserted.
- `aria-describedby` and `aria-details` pass-through: not asserted.
- Only desktop engines (Chromium, Firefox, WebKit) were run. Touch and pen were not exercised.
- Other families' specs were not run, and `npm run check` was not run (the orchestrator runs it once every family is in, per D-4).
