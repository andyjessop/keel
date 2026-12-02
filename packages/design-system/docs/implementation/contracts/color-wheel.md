# ColorWheel implementation contract

Status: implemented by the `color-wheel` worker on branch `comp/color-wheel` (base `698c2d9`). Revision 1, written after implementation. Nothing here is approved as a family: the orchestrator closes parity. Every `SD-W` item below is a proposed source difference for the orchestrator to classify.

Source: react-spectrum `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`, read raw in full: `useColorWheel.ts`, `useColorWheelState.ts`, `ColorWheel.tsx`, plus `useMove.ts` and `createKeyboardShortcutHandler.ts` (the brief links only the first three, but the wheel's keyboard and drag rules live in the other two). Brief: `docs/component-kit/components/color-wheel.md`. Audit: `docs/component-kit/reference/react-aria-audit.md`, "ColorWheel and ColorWheelTrack" (C31).

## 1. Identity

- Tag `ui-color-wheel`. Behaviour `attachColorWheel(root, options)` in `src/behaviours/color-wheel/`. Element `src/elements/color-wheel.ts`.
- Owned parts: `ColorWheel` (the host element) and `ColorWheelTrack` (`data-ui-part="track"`). The thumb (`thumb`, the source's ColorThumb) and the native range input (`input`, the source's visually hidden input) are the parts the brief's markup names, and the controller requires all four.
- Closest integrated family: `color-area`. I followed its element lifecycle, its `lifetime`/`createOwner` pattern, `trackPointer`, `observeFormReset` and its request, change and commit protocol, including its approved rulings (no gradient written, the thumb preview is one custom property, the host's label is read and never written).
- Dependencies: the shared colour model `src/internal/color.ts` (colour-swatch's model, imported and not forked). No DOM dependency on another component.
- Shared modules changed: none. Events reused: `ui-value-request`, `ui-value-change`, `ui-value-commit`. State token used: `disabled`. Extension used: `data-ui-dragging`. No new names are registered.

## 2. Anatomy and initialisation

```html
<ui-color-wheel aria-label="Hue" outer-radius="100" inner-radius="60" default-value="hsl(0, 100%, 50%)">
  <svg data-ui-part="track" width="200" height="200" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="80"></circle></svg>
  <input type="range" data-ui-part="input" name="hue">
  <span data-ui-part="thumb"><svg width="12" height="12" aria-hidden="true"></svg></span>
</ui-color-wheel>
```

```js
import { attachColorWheel } from '@keel/design-system/behaviours/color-wheel';
const handle = attachColorWheel(root, { defaultValue: 'hsl(0, 100%, 50%)', outerRadius: 100, innerRadius: 60, onValueCommit: c => {} });
```

The thumb holds a small SVG because an empty `span` has no box, and a pointer cannot press it. The element is ready when each part occurs exactly once inside it, the radii are valid and the colour parses.

## 3. Decisions

Each decision names the source line it follows (`useColorWheel.ts` is "CW", `useColorWheelState.ts` is "CS", `ColorWheel.tsx` is "RAC", `useMove.ts` is "MV", `createKeyboardShortcutHandler.ts` is "KS").

1. **Colour value.** Default `hsl(0, 100%, 50%)` (CS 75, 122-124). Strings go through the shared `parseColor`; unsupported text throws `ColorError`. An RGB colour converts to HSL, while HSB, saturation, lightness, brightness and alpha are kept (CS 139-142). Controlled while `value` is defined.
2. **Ring.** A press counts only when its distance from the track's centre is strictly between the inner and outer radii (CW 180-189). The centre is the track's measured box centre, at the press. A zero-size or disconnected track takes no press.
3. **Radii (SD-W1).** Both are required (CW 36-41 declare them without defaults). Each must be a finite number, the inner radius must be at least 0 and the outer radius must be greater than the inner. Anything else throws, and a refused snapshot changes nothing. The source does not check them.
4. **Press on the ring.** The hue becomes the angle of the press at once (CW 192), the input takes focus (CW 194), and a `track` session starts (CW 195). Only a primary button counts for a mouse. Alt, Ctrl or Meta with a mouse press is ignored (CW 231-236).
5. **Press on the thumb.** A `thumb` session starts without changing the hue (CW 260-291).
6. **Drag.** The thumb's point, on the thumb radius `(inner + outer) / 2`, moves by each pointer delta, and the hue is the angle of that point (CW 98-111). The press is the origin, so the first delta is measured from it (MV 195-201). A sample that did not move is ignored (MV 51-53). The drag follows the pointer's movement, not its absolute angle, because that is what the source does.
7. **Replaced colour during a drag (SD-W5).** When the host replaces the colour mid-drag, the drag restarts from the new hue. The brief requires this ("previous sessions cannot overwrite current accepted channels"), and the source does not do it. An echo of the controller's own request keeps the position, because re-anchoring on every echo would restart the drag from the rounded hue on each move.
8. **Keys.** ArrowUp and ArrowRight increase the hue, and ArrowDown and ArrowLeft decrease it. Shift makes an arrow step a page (CW 77-109). Arrows ignore other modifiers (MV 238-264). PageUp and PageDown step a page only with no modifier, because the source matches shortcuts exactly (KS 201-216). Each key is one session that commits at once with reason `keyboard`.
9. **Home and End.** The source has no handler for them, so the native range input moves them (CW 371-373). Keel does the same. The native result is measured in each engine (see section 7).
10. **Page steps snap.** A step lands on a multiple of its size: 10 plus a page of 15 gives 25, which `roundToStep` rounds to 30 (CS 184-191). This is the source's behaviour and Keel keeps it.
11. **Wrap.** A value above 360 becomes 0, then the hue is wrapped and rounded to the step (CS 155-160). The colour model keeps exactly 360 (`color.ts` 114-116, 309), so a press just under 360 degrees stores 360, which is the same colour as 0. The native End key reports 360, which is stored as 0.
12. **Right to left.** The source has no direction handling for the wheel (CW and CS have none, and MV 240-262 does not mirror arrows). Keel does not mirror either. The brief asked for RTL to be ported, and porting the source's behaviour here means not mirroring, which is what the test checks.
13. **Native input.** A trusted `input` event on the range input sets the hue to its value, with reason `native`, and it is not a session, so it commits nothing (CW 371-373). Untrusted events are ignored, as in colour-area (decision 17 there).
14. **Commit and cancel (SD-W6).** `ui-value-commit` fires once per session, with the release reason or `cancel`. The source's `onChangeEnd` has no reason and fires when dragging stops (CS 203-212). Keel's `cancel` comes from `pointercancel` or `lostpointercapture` on the captured pointer, which `trackPointer` records. The source does not end a drag on a pointer cancel that came before any movement: MV 205-215 calls `onMoveEnd` only when `didMove`, and the drag listeners only listen for `pointerup` (CW 149, 198).
15. **Form reset.** A form reset proposes the default colour with reason `reset`, after the browser has restored the native input (CW 73; `observeFormReset`).
16. **Disconnect and reconnect.** A session released by a disconnect commits nothing. The uncontrolled colour is not kept across a rebuild, as colour-area decision 28 and the source's remount both do.
17. **Disabled.** Presses and keys are ignored. The input is natively `disabled`, and the `disabled` token goes on the root, the track and the thumb (CW 223-224, 260-261; RAC 86-91, 135-154).
18. **Thumb placement (SD-W3, SD-W4).** The thumb is a sibling of the track, as the brief's markup puts it. The source nests it inside the track. Its position is the measured track centre, relative to the root, plus the thumb point (CS 181-183; CW 292, 354-355). The source uses `outerRadius` as the centre, which assumes a track exactly `2 × outerRadius` wide. Keel measures the centre, so the thumb and the hit test agree whatever size the host gave the track. The root is `position: relative`, so the thumb's containing block is the root (RAC 77-79).
19. **Preview (colour-area decision 26).** `--ui-color-wheel-preview` holds the pure hue at full saturation and half lightness, opaque (CS 214-220). The controller writes no background.
20. **Appearance not written (SD-W2).** The conic gradient, the clip path that makes the ring, `forced-color-adjust`, and the track's width and height are not written (CW 320-349). The host draws the ring and sizes the track. The hit test still enforces the ring.
21. **Input attributes.** `min`, `max` and `step` come from the hue channel range (0, 360, 1). The `value` attribute is the default hue, and the property is the accepted hue, so a form reset returns to the default. `aria-valuetext` is `${formatChannelValue}, ${getHueName}` (CW 361-368). `name` and `form` are written only when the options define them.
22. **Names (CI-4 for the root).** The input is named as the source names it (CW 294-303, `useLabels`). A label the host gave the input is never written over. Otherwise the root's `aria-label` is copied to the input, or the root's `aria-labelledby` tokens are copied (written with `life.tokens`, D-068). When both are present, the input's own id comes first in its `aria-labelledby`, as `useLabels` does. The default name is the channel name "Hue" from the shared model. The root's labels are host input: they are read and never written, and `aria-label`, `aria-labelledby` and `lang` are observed for that reason. If the host writes the input's label after attachment, the controller stops owning that label. The root gets no role or label (RAC 82 passes only global DOM props).
23. **Locale.** The `locale` option, or `localeOf(root)` (K19). The source reads the I18nProvider, which Keel replaces with the element's `lang` (framework-only mapping, not an output difference).
24. **Events.** `ui-value-request` (cancelable; `{value, reason, originalEvent?}`), `ui-value-change` (after an uncontrolled acceptance, never after `update()`) and `ui-value-commit` (`{value, reason}`, once per session). Controlled: the display waits for the host's `value`.
25. **Not implemented.** `className`, `style`, `render`, `slot`, context and `isDisabled` props as React plumbing (framework-only). Hover and focus are native pseudo-classes.
26. **Touch.** The pointer path is used in every engine. The source's test-only mouse and touch fallback (MV 107-186) is not ported.

## 4. API mapping

| Source member | Keel |
| --- | --- |
| `value`, `defaultValue` | option `value` / `defaultValue`; attributes `value` / `default-value`; controlled while `value` is defined |
| `onChange(Color)` | `ui-value-request` (cancelable), then `ui-value-change` (uncontrolled) |
| `onChangeEnd(Color)` | `ui-value-commit`, reason = release reason or `cancel` |
| `outerRadius`, `innerRadius` | options and attributes `outer-radius`, `inner-radius` (required; SD-W1) |
| `isDisabled` | option and attribute `disabled`; token `disabled` on root, track and thumb |
| `name`, `form` | options and attributes; written to the input only when defined |
| `aria-label`, `aria-labelledby` | host input on the root, composed onto the input (decision 22) |
| `aria-describedby`, `aria-details`, `aria-errormessage` | native attributes on the input, host-owned |
| `ColorWheelState.hue`, `value` | `handle.value` (accepted colour); the hue is its channel |
| `ColorWheelState.isDragging` | `data-ui-dragging="true"` on the thumb; `handle.dragging` |
| `getThumbPosition`, `setHueFromPoint`, `setHue`, `increment`, `decrement` | internal (`model.ts`); not public |
| `getDisplayColor()` | `--ui-color-wheel-preview` (decision 19) |
| `ColorWheelTrack` | `data-ui-part="track"` (native SVG or element; decision 20) |
| `className`, `style`, `render`, `slot`, `ColorWheelContext`, `ColorWheelStateContext` | framework-only, not implemented |
| `GlobalDOMAttributes`, `DOMProps` | native host attributes |

## 5. State machine

One owner per attachment, `colorWheelMachine` (`machine.ts`), with states `idle`, `dragging` and `detached`. The owner holds the session (kind, pointer id, reason, the ring it started on, and a generation). The accepted colour lives in the controller.

| From | Event | To | Effects |
| --- | --- | --- | --- |
| idle | START (track or thumb press) | dragging | track the pointer on the track or the thumb, in a child scope |
| idle | START (key) | dragging | none; END follows in the same handler |
| dragging | END(reason) | idle | release the scope; commit with `reason` |
| dragging | CANCEL | idle | release; commit with reason `cancel` |
| idle | END or CANCEL | idle | ignored (no session) |
| dragging | START | dragging | ignored (a session is already running) |
| any | DESTROY | detached | release; stop the owner; destroy the lifetime |
| detached | START, END, CANCEL | detached | ignored |

Pointer samples are not transitions: the tracker reports them while the owner is dragging and the session is live. The DOM reads that decide whether a press lies on the ring happen in the pointer listener, and only a valid press sends START. A change to the ring or to `disabled` sends CANCEL before it applies. A change to the colour does not end a session, but it restarts the drag's position (decision 7). A refreshed or reattached element follows the element lifecycle in `elements/base.ts`.

## 6. Ownership

| Node | Attribute or style | Written when | Restored on destroy |
| --- | --- | --- | --- |
| root | `data-ui-root="color-wheel"` | attach | yes (lifetime) |
| root | `position: relative` | attach and projection | yes, if unchanged |
| root | `data-ui-ready`, `data-ui-state` | lifecycle, tokens | yes |
| track | `touch-action: none` | attach | yes |
| track | `data-ui-state="disabled"` | projection | yes (tokens) |
| thumb | `position`, `left`, `top`, `transform`, `touch-action` | projection | yes |
| thumb | `--ui-color-wheel-preview` | projection | yes |
| thumb | `data-ui-dragging`, `data-ui-state` | projection | yes |
| input | `min`, `max`, `step`, `value` attribute and property | projection | attributes yes; the property keeps the accepted value (not an attribute) |
| input | `aria-valuetext` | projection | yes |
| input | `aria-label`, `aria-labelledby`, `id` (only when both labels exist) | decision 22 | yes; a host-written label stops being owned |
| input | `disabled`, `name`, `form` | only when set | yes |

Style properties the controller writes: `position` (root and thumb), `left`, `top`, `transform` and `touch-action` (thumb and track), and the custom property on the thumb. Nothing else. A restore happens only when the current value still equals the controller's last write, so a later host write survives (`controller.ts`).

## 7. Acceptance matrix

Total: **50 cases** in `tests/browser/color-wheel.spec.js`. Every title starts with its requirement ID. Chromium, Firefox and WebKit each pass 50 of 50 (run once per engine after the last change).

| ID | Cases | Coverage |
| --- | --- | --- |
| COLOR-WHEEL-001 | 4 | HSL and HSB keystroke (loop of 2); default colour; explicit alpha survives |
| COLOR-WHEEL-002 | 14 | Eight quadrant presses (loop); drag through the wrap both ways; keys wrap and page (loop of six); thumb drag; native Home and End; one arrow is one step in each engine; RTL not mirrored |
| COLOR-WHEEL-003 | 6 | Thin ring; thick ring from the centre; four invalid radius shapes (loop) |
| COLOR-WHEEL-004 | 3 | Resize of the track mid-drag (thumb at the new centre, no NaN); track moved mid-drag; zero-size track takes no press, removed track ends a drag with no later event |
| COLOR-WHEEL-005 | 2 | Controlled refusal keeps the host value; a colour the host applies mid-drag restarts the drag |
| COLOR-WHEEL-006 | 4 | Disabled (presses, keys, tokens); `pointercancel` and `lostpointercapture` (loop of two); disconnect mid-drag |
| COLOR-WHEEL-007 | 3 | Submitted value follows a keystroke; reset restores and reports `reset`; accessible name, limits and value text |
| COLOR-WHEEL-008 | 6 | Complete markup ready, root gets no role; root label copied to input; channel name when no label; labelledby and both; `lang` selects the locale; options before connection |
| COLOR-WHEEL-009 | 3 | Snapshot clears a stale `disabled` and `name`; thumb replaced reattaches; nested colour area's thumb is not the wheel's, one action gives one request, change and commit |
| COLOR-WHEEL-010 | 1 | Controlled hue: rejection, synchronous acceptance, options update emits no request; DOM and submitted values agree |
| COLOR-WHEEL-011 | 1 | Disconnect during a press, reconnect; no stale session; fresh fixture; the same press commits once |
| COLOR-WHEEL-012 | 2 | Two instances independent; destroy restores owned attributes and keeps a later host label and host attributes |
| COLOR-WHEEL-013 | 1 | Same markup forward and reverse, twice; resource baseline after each unmount |

Channel coverage: the hue is the only channel the wheel changes. Saturation, lightness, brightness and alpha are kept by a hue change, and 001 asserts that. Controlled value is covered in 005 and 010, and form submission and reset in 007 and 010. The audit lists only `disabled` as ColorWheel's state, so no `readonly`, `invalid` or `required` case exists.

## 8. Source differences and evidence gaps

Source differences (proposed; each one in section 3 with its number):

- **SD-W1** Radii validation is added (decision 3). The source does not check the radii.
- **SD-W2** No track appearance: gradient, clip path, forced colours, track size (decision 20). Appearance is host work.
- **SD-W3** The thumb is a sibling of the track, not a child. Brief markup overrides the source. Recommend a decision: keep the sibling (the brief), accepting the measurement below.
- **SD-W4** Thumb and hit test use the measured track centre, not `outerRadius` (decision 18).
- **SD-W5** A host-replaced colour restarts the drag, except for an echo of the controller's own request (decision 7). The brief requires it.
- **SD-W6** `cancel` is reported for `pointercancel` and `lostpointercapture`. The source does not end a drag on a cancel that came before any movement (decision 14, from reading the source, not measured).
- **SD-W7** The press is prevented only when the controller accepts it (decision 4). The source's move hook prevents the default for every primary press on the track, including presses off the ring (CW 228-238; MV 217-221). Not measured.
- **SD-W8** A ResizeObserver on the root and the track re-places the thumb when either changes size. Keel addition, not in the source (no observer there).

Evidence gaps:

- **Layout move without a size change.** A track moved by its siblings, with no size change of the track or root, is re-placed on the next pointer move or `refresh()`, not at once. The fixture showed this (a 30 px shift in WebKit before the press). This is a limitation of measuring a sibling thumb; the source's nested thumb has no such gap.
- **Pointer types.** Only mouse input was driven. Touch and pen are not exercised.
- **Trusted reset.** Form reset was run through `form.reset()`, not a reset button click. The controller's reset path is the same, but the trusted click is not asserted.
- **Locales.** Only `de` is asserted (by comparison with the model's own name). The other colour strings come from `color-strings.ts` and are not individually tested here.
- **Visual parity.** The ring, gradient and thumb look are not verified. Only geometry and behaviour are.
- **Pointer 360.** The hue 360 that a press just under 360 degrees stores is not asserted directly. It follows from the keyboard wrap and the model's exact-360 rule, which are tested.
- **Nested composition.** The nested component in case 009 is an unregistered `ui-color-area` (only its markup is used), not a registered colour area.

## Orchestrator review (revision 1)

- Accepted: SD-W1 (radii validated), SD-W2 (no track appearance, shared rules), SD-W3 (the thumb stays a sibling of the track, as the brief's markup shows; a pure move of the track is picked up at the next pointer move or `refresh()`), SD-W4, SD-W5 (brief-governed restart on a host-replaced colour), SD-W6, SD-W7 and SD-W8 (a ResizeObserver re-places the sibling thumb, needed by SD-W3). No RTL mirroring, as in the source.
