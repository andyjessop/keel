# ColorPicker implementation contract

Status: implemented by the `color-picker` worker on branch `comp/color-picker` (base `67c979a`). Revision 1, written after implementation. Nothing here is approved as a family: the orchestrator closes parity. Items marked **SD-n** are source differences for the orchestrator to classify. Items marked **D-n** are Keel decisions with a source reason.

Source: react-spectrum `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Brief: `docs/component-kit/components/color-picker.md`. Audit chapter: `docs/component-kit/reference/react-aria-audit.md`, "Colour controls" (lines 587-606) and the ColorPicker entry (lines 655-659). Closest integrated family: `color-area` (I followed its lifecycle, `defineMachine`/`createOwner` use, element base and spec layout).

Pinned source read in full: `ColorPicker.tsx` (83 lines, cited as CP) and `useColorPickerState.ts` (29 lines, cited as UCS).

## 1. Identity

- Tag: `ui-color-picker`. Behaviour: `attachColorPicker(root, options)` in `src/behaviours/color-picker/` (`index.ts`, `machine.ts`). Element: `src/elements/color-picker.ts`.
- Owned parts: `ColorPicker` only. The source renders no DOM (CP 69-82 render a `Provider` around `renderProps.children`), so there are no parts, no state selectors and no structure.
- Host boundary: a `ui-color-picker` element is justified because the brief asks for an explicit lifecycle and property boundary. It has no parts, so a change of structure never reattaches it.
- Dependencies, through their public surface only: `ui-color-area`, `ui-color-slider`, `ui-color-wheel`, `ui-color-field`, `ui-color-swatch-picker`, and `ui-color-swatch`. The sixth is an addition: the orchestrator's family note lists `ColorSwatch`, although the brief's dependency list omits it (SD-5). Shared colour model: `src/internal/color.ts` (`normalizeColor`, `colorsEqual`), reused, not forked.
- Shared services used: `lifetime`, `createOwner`/`defineMachine`, `emit`, `register`, `UiElement`.

## 2. Anatomy and initialisation

Plain HTML, with no stylesheet and no React:

```html
<ui-color-picker default-value="#336699">
  <ui-color-area color-space="hsl" x-channel="saturation" y-channel="lightness" aria-label="Colour area">
    <div data-ui-part="area"><svg width="200" height="200" aria-hidden="true"></svg>
      <input type="range" data-ui-part="x-input"><input type="range" data-ui-part="y-input"><span data-ui-part="thumb"></span></div>
  </ui-color-area>
  <ui-color-field><label for="f-i" data-ui-part="label">Hex</label><input id="f-i" data-ui-part="input"><span data-ui-part="status"></span><span data-ui-part="error" hidden></span></ui-color-field>
</ui-color-picker>
```

Children may connect before the picker or after it. A child that connects first is uncontrolled, and the picker brings it under control (D-11). A child with neither a `value` nor a `default-value` fails at its own attachment (the slider does), so give each editor a default in markup that may connect first. The picker uses no `role` and no `aria-*` of its own. Its editors keep their own names. Plain JavaScript can call `attachColorPicker(div, {defaultValue})` on any connected element; no custom element is needed for the behaviour (COLOR-PICKER-007).

## 3. Decisions

- **D-1 Shared owner, no DOM.** The accepted colour lives in the machine's context (`machine.ts`, `Ctx.accepted`). Nothing else holds it. Source: UCS 9-14 (one `color` state) and CP 58-82 (one provider, no DOM).
- **D-2 Default colour.** An uncontrolled picker starts from `defaultValue`, or `#000000` when it is absent. Source: UCS 18, `props.defaultValue || '#000000'`. The default is read only at attachment, as `useControlledState` does (UCS 19). An `update()` that omits `defaultValue` reverts the stored default to `#000000` (the snapshot rule in `docs/implementation/conventions.md` section 4), but the accepted colour is kept.
- **D-3 Controlled or not.** The picker is controlled when `value !== undefined` (UCS 19, `value || undefined`). The mode is fixed per attachment, as for the colour area: a snapshot that changes it throws `A colour picker cannot switch between controlled and uncontrolled`, and leaves the picker unchanged.
- **D-4 Child registry, no context.** Children are found by tag inside the picker, and the picker owns a child only when the child's nearest `[data-ui-root="color-picker"]` ancestor is the picker. This keeps nested pickers' children out. Source: CP 69-82 supplies context; the Keel equivalent is the host markup (brief, "Options and value channels"). The tags are `ui-color-area`, `ui-color-slider`, `ui-color-wheel`, `ui-color-field`, `ui-color-swatch-picker` and `ui-color-swatch`.
- **D-5 Child proposals.** A child's `ui-value-request` is caught in the capture phase on the picker (`index.ts`, the `life.listen` call with `{capture: true}`). The picker calls its host callback, which the element turns into one picker-level `ui-value-request`, and then acts on the answer. The child's own event is stopped at the picker, so host listeners see one request per user action, never two. A child that proposes `null` (an empty field) is refused. Source: UCS 24, "if (color != null)" ignores null.
- **D-6 Accept and fan out (uncontrolled).** An accepted proposal goes to the machine as `PROPOSED`. The machine increments the revision, sets the accepted colour, and runs two effects in order: `broadcast` (every child is written first) and then `change` (one `ui-value-change`). So a host listener that reads a child's value in its change handler sees the new colour. Source: UCS 19-26 (`setColor` updates the controlled state and calls `onChange`).
- **D-7 Controlled acceptance.** A controlled picker that accepts a proposal does not change its colour. It waits for the host to update `value`, and the child keeps showing the accepted colour until then. This matches the colour area's `propose` (`src/behaviours/color-area/index.ts` 263-286, "wait for the host").
- **D-8 Host update.** A `value` update (through `update()`, `.options` or the attribute) sends `HOST_VALUE`. It fans out the colour and increments the revision, but emits no change event. The brief requires this (`update` never emits a notification).
- **D-9 Writing children.** The picker writes each child through its public `.options`, using the `Color` object: `child.options = {...child.options, value: color}`. A `Color` carries its channels and alpha exactly; a hex string would round them. The swatch takes `color`. Spreading `child.options` keeps the child's other explicit options (`src/elements/base.ts` 193-197, a complete snapshot). The attributes of a child (`channel`, `color-space`) are not touched.
- **D-10 Echo guard.** A child request raised while the picker is writing children is refused and is not a proposal (`fanning` flag in `index.ts`). Children emit requests only for user input, so this is a safety guard, not a path that normally runs. The revision does not change for an echo.
- **D-11 Uncontrolled children are brought under control.** A child that attached before the picker reached it is uncontrolled, and an uncontrolled child refuses a `value` write (D-3 applied to the child). The picker then detaches that child, writes the colour while it is detached (its snapshot is kept), and reinserts it. The reinserted child attaches controlled. Removing a focused child loses its focus. Two situations hit this path: `attachColorPicker` on a plain element whose children already exist (COLOR-PICKER-007), and a child with a `default-value` but no `value` added after attachment (COLOR-PICKER-005). A child that fails for any other reason is reported with `reportError`, and the other children still update.
- **D-12 Added and removed children.** The picker observes its subtree for insertions (`MutationObserver`, `childList`). It runs a sync only when an added node is, or contains, a child tag, so the children's own internal DOM changes cannot start a loop. There is no subscription per child; the picker finds children by query on each fan-out, so a removed child is simply no longer written. A removed child keeps the colour the picker last wrote, and reinserting it brings it back into step (the same observer).
- **D-13 Refresh.** `refresh()` and an attachment both send `SYNC`: the machine re-broadcasts the accepted colour. Children replaced under the picker are written at the next refresh or insertion.
- **D-14 Lifecycle.** Attachment runs `lifetime(root, 'color-picker')`, which writes `data-ui-root="color-picker"` and releases the capture listener and observer on destroy. `disconnect` destroys the controller; `connect` attaches a new one. An uncontrolled picker keeps its accepted colour across disconnect and reconnect: the element's `preserve` returns the accepted colour as `defaultValue`. A controlled picker's colour always comes from its `value`.
- **D-15 Destroy.** `destroy()` sends `DESTROY` (any state moves to `stopped`) and then releases the lifetime. A second call returns at once (`owner.alive`). Events after `stopped` are ignored.
- **D-16 Events.** Two events on the picker: `ui-value-request` (cancelable; detail `{value, reason, originalEvent?}`) and `ui-value-change` (detail `{value, reason}`). Both come from `UI_EVENTS` (`src/internal/events.ts` 11, 13) and bubble and compose through `emit`. A child's `ui-value-commit` (its own end-of-adjustment event) is not stopped and still bubbles through the picker. The picker adds no commit event of its own, because the source's `ColorPicker` has no such notification.
- **D-17 Reason.** The picker passes a child's `reason` through unchanged. Each child family defines its own reason union.
- **D-18 Nested pickers.** A request from an inner picker's own event is not a child editor's proposal, so the outer picker ignores it (only the child tags are handled). This was a real bug found by COLOR-PICKER-012 and fixed before the final run.
- **D-19 Popup.** The picker has no popup, trigger or dialog. Any surrounding popup belongs to the host. Opening or closing it changes nothing (COLOR-PICKER-006).
- **D-20 Styles and attributes.** The picker writes only the `data-ui-root` marker (lifetime) and `data-ui-ready` (base). It writes no style. Each child writes its own functional geometry, as in its own contract.
- **D-21 No React context and no render props.** The source's context values (CP 70-78) and the `children` function (CP 43-48) are replaced by plain subscriptions through the children's `.options` and events. The function form has no Keel equivalent, because the host writes the markup directly.

## 4. API mapping

| Source member | Keel | Notes |
| --- | --- | --- |
| `ColorPickerProps.value` (UCS 7, `ValueBase`) | `value` option; `value` attribute | String or `Color`. Controlled while defined. |
| `defaultValue` | `defaultValue` option; `default-value` attribute | Defaults to `#000000` (D-2). |
| `onChange(Color)` | `onValueChange` option; `ui-value-change` event | Fires after an accepted uncontrolled change only (D-6). |
| (none in source; shared protocol) | `onValueRequest` option; `ui-value-request` event | Cancelable, so a host can refuse a child's proposal (D-5). |
| `ColorPickerRenderProps.color` (CP 38-41) | `value` getter (`handle.value`) | The accepted colour. |
| `ColorPickerState.color` (UCS 10) | `value` getter | Same. |
| `ColorPickerState.setColor` (UCS 13) | native: child proposals and host `value` updates | No public setter; children propose (D-5). |
| `children` (CP 43-48) | plain host markup | The function form is not ported (D-21). |
| `slot` / `SlotProps` (CP 43, 59) | native | React slot mechanics; framework only. |
| `ColorPickerContext`, `ColorPickerStateContext` (CP 51-52) | framework only | Replaced by the tag registry (D-4). |
| `ColorSliderContext` etc. (CP 73-78) | host composition | Children are found by tag (D-4). |
| `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid` | not exposed | The source's picker props do not include them (UCS 7 extends `ValueBase` only). |
| Inherited DOM members | none | The picker renders no element. |
| `class`, `style`, render-prop state | none | The source's root has no class or style. |

## 5. State machine

Machine `color-picker` (`machine.ts`). States `ready` and `stopped`. Context: `accepted` (the colour) and `revision`.

| State | Event | Guard or condition | Next | Effects and notes |
| --- | --- | --- | --- | --- |
| ready | `PROPOSED` (value, reason) | uncontrolled and accepted by host | ready | revision + 1, accepted = value; `broadcast`, then `change` (D-6). |
| ready | `HOST_VALUE` (value) | controlled host update or `update()` | ready | revision + 1, accepted = value; `broadcast` only (D-8). |
| ready | `SYNC` | attach, `refresh()`, children inserted | ready | `broadcast` the accepted colour (D-13). |
| ready | any | controlled and proposal refused, or refused by host | ready | No machine event: the controller refuses the child's event (D-5, D-7). |
| any | `DESTROY` | | stopped | `stopped` effect; lifetime released (D-15). |
| stopped | `PROPOSED`, `HOST_VALUE`, `SYNC` | | stopped | Ignored ("the controller is destroyed"). |

The controller decides whether a proposal may proceed (the host callback, the null check, the echo guard). The machine decides what the accepted colour becomes and which effects run. Each effect has one place that carries it out: `broadcast` (writing children, `index.ts` `broadcast`), `change` (the host's change callback), `stopped` (nothing; the controller releases the lifetime).

## 6. Ownership

| Target | What is written | How it is restored |
| --- | --- | --- |
| The picker element | `data-ui-root="color-picker"` | Lifetime: conditional restore on destroy (a host value survives). |
| The picker element | `data-ui-ready` | Base element. |
| Each child element | `.options` (a complete snapshot with `value`, or `color` for the swatch) | Not restored: the child owns its state. The colour is the accepted colour, and it changes when the picker accepts another one. |
| A child removed for D-11 | detach, snapshot, reinsert | Reinserted at the same place (`nextSibling`). |

No styles, no ARIA and no classes are written by the picker. The attributes a child writes are its own.

## 7. Acceptance matrix

Each requirement has the cases below. Titles start with the requirement ID (`COLOR-PICKER-0NN`). The spec runs each of these in Chromium, Firefox and WebKit.

| Requirement | Cases | Cases in spec |
| --- | --- | --- |
| COLOR-PICKER-001 composition: one accepted colour reaches every editor | Keyboard edit of the area, slider and wheel (a loop of three); a typed colour in the field | 4 |
| COLOR-PICKER-002 one request and one change per action; no echo; child requests not seen at the picker | One keystroke, twice; the event types seen | 2 |
| COLOR-PICKER-003 refused controlled request; later acceptance waits for the host | Refused, then accepted but not changed, then the host's replacement | 1 |
| COLOR-PICKER-004 space conversion keeps alpha | An `hsla` colour through four editors in different spaces, then an edit | 1 |
| COLOR-PICKER-005 add, remove, reconnect during notifications | Removed editor keeps its colour and reinsertion resyncs; removal inside a change event; an added uncontrolled slider | 3 |
| COLOR-PICKER-006 popup does not change the colour | A surrounding `<dialog>` opened and closed | 1 |
| COLOR-PICKER-007 provider capability without the element | `attachColorPicker` on a plain `div`; marker released on destroy | 1 |
| COLOR-PICKER-008 complete markup is ready; names kept; no added role | Readiness of all seven elements; the area's label; no `role` on the picker | 1 |
| COLOR-PICKER-009 options snapshot rules | An uncontrolled snapshot replacement emits nothing; a snapshot that switches mode throws and changes nothing | 2 |
| COLOR-PICKER-010 options channel: reject, accept, replace without a user request | Refusal, acceptance, then a host `options` replacement, one request and no change | 1 |
| COLOR-PICKER-011 disconnect and reconnect leave no stale listener | One edit after reconnect sends exactly one request | 1 |
| COLOR-PICKER-012 independent instances; nested pickers; destroy restores only owned attributes | Two pickers; inner editor does not move the outer picker; a host `data-ui-root` survives removal | 3 |
| COLOR-PICKER-013 repeated and reordered runs return to baseline | The composition twice in both orders; a second composition starts from its own default | 2 |

Total: 23 cases, 13 requirements, each requirement has at least one case. Variants are loops inside the test (editors a, s, w), not separate hand-written rows. The shared release check (`expectReleased`, supplied as `verifyReleased`) runs after every case.

## 8. Source differences and evidence gaps

Source differences:

- **SD-1 Children are host markup.** No context and no provider tree (D-4, D-21). The brief asks for this.
- **SD-2 A host `value: null` is refused with `TypeError`.** The source's `useColor(null)` returns null, so a null `value` acts as uncontrolled (UCS 17, 19). Keel reports the refusal, because a controlled picker must have a colour. A child's null proposal is refused silently instead (D-5).
- **SD-3 Requests are cancelable DOM events.** The source has only `onChange` (UCS 19). The request step is the shared request/acceptance protocol from the brief.
- **SD-4 A controlled picker's accepted colour changes only on a host update.** The source's `useControlledState` (UCS 19) behaves the same way; the difference is only that Keel names the request step (SD-3).
- **SD-5 `ui-color-swatch` is a child.** The brief's dependency list omits it, but the orchestrator's family note includes `ColorSwatch`. It takes the colour as `color` and has no request.
- **SD-6 A mode switch is refused.** The source has no mode switch; Keel's rule follows the colour area (D-3).
- **SD-7 Host callbacks are not settable on the element.** The element's event options override them (`base.ts` 274), so the element's host hooks are DOM events and `preventDefault()`. The direct API keeps the callbacks.
- **SD-8 Children added or refreshed under a live picker can lose focus.** D-11 detaches and reinserts an uncontrolled child. A focused child loses its focus. The source has no counterpart.

Evidence gaps (not tested or not verified):

- **Field text buffer.** The brief asks for the buffer and revision policy in COLOR-PICKER-004. The case tests the colour space and alpha, not an incomplete typed buffer in another editor. What a field does with an unsubmitted buffer when the picker's colour changes is not asserted.
- **Options set before the element is defined.** The spec sets `.options` before connection (on detached, upgraded nodes), not before the custom element definition. The `base.ts` upgrade path (`#recover`) is not exercised here.
- **Focus during D-11.** Detaching and reinserting a child that has focus is not tested.
- **Input methods.** Keyboard only. No pointer, touch or pen. The children's pointer behaviour is their own family's evidence.
- **Swatch picker with a colour it does not list.** The case does not assert which item, if any, the swatch picker selects when the picker's colour is not one of its items.
- **Not run:** the package export entries, the shared `check:registration` and `check:suite` gates, the React adapter, and `npm run check`. These belong to the orchestrator.
- **Verification level:** local browser integration, real custom elements, three engines, one run each. Not a deployed end-to-end run.

## Orchestrator review (revision 1)

- Accepted: D-4 (children found by tag and nearest picker root, including `ui-color-swatch`, SD-5), D-5 (one picker-level `ui-value-request`; a child's request stops at the picker), D-11 with SD-8 (a child attached before the picker reached it is detached, written and reinserted, which loses focus; in tree order the picker normally attaches first and children start controlled), D-12.
- Gaps: pointer input through the picker (each child's own spec proves its pointer path), focus during D-11, options set before definition, the field's incomplete-text policy.
