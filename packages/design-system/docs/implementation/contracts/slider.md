# Slider family contract

Status: **DRAFT, revision 1, not frozen.** Drafted by the `slider` worker (attempt `slider-1`) from the brief, the exact source slice, the pinned Adobe source and the conventions. The orchestrator reviews, amends, hashes and freezes it before any implementation starts. Anything marked **Proposal**, **Decision** or **Issue** is not approved until the orchestrator says so. I cannot approve my own omissions.

Section 0 lists every point that needs an orchestrator decision, with the recommendation I would take if you say "go with the recommendations". The rest of the document gives the detail behind each one.

## 0. Decisions needed from the orchestrator

| ID | Question | Recommendation | Section |
| --- | --- | --- | --- |
| OD-1 | **Thumb identity.** The brief's markup has no per-thumb key. Conventions require stable identity for collection items, and the brief says array position is not identity. | Each thumb carries a unique, non-empty `data-ui-key`. A missing or duplicate key is invalid input. The value array index is the thumb's position in tree order, which is the source's `index` as an API position only. Commands take the key. | 2, 3 |
| OD-2 | **What the thumb element is.** The source wraps a positioned `div` around a visually hidden `input`. The brief's markup makes the `input` itself the thumb part. | Keep the brief's shape: the native `input` is the part, and the controller positions it. This avoids a second node that carries no meaning. The cost is that the visible native handle is the input, so the appearance layer must restyle it. | 2, 5 |
| OD-3 | **Value shape and defaults.** The source returns a number for a scalar value and an array otherwise, and with no default it uses `[minValue]`. | Shape is a number when `value` or `defaultValue` is a number, otherwise an array with one entry per thumb. With no option, each thumb starts from its own `value` attribute if present, else `minValue`. | 4 |
| OD-4 | **Events.** The source has continuous `onChange` and terminal `onChangeEnd`. The registry has `ui-value-request` and `ui-value-change`, but no adjustment-end name. | Use `ui-value-request` (cancelable) for each proposed change, `ui-value-change` only for an accepted uncontrolled change, and **register a new `ui-change-end`** (non-cancelable, `{value, index, key, reason}`) once per completed adjustment. | 4, 7 |
| OD-5 | **Native events for controller-made changes.** A pointer drag or a takeover key step changes the value by script, which fires no `input` or `change`. The form field's dirty and touched logic depends on those native events. | Dispatch `input` for each accepted change and `change` once at the end of an adjustment, but only when the value actually changed. That matches what a browser does for a native step. | 4, 6 |
| OD-6 | **Keyboard takeover set.** Measurements show native arrows match the source in LTR and vertical, but not for Shift+Arrow, Page keys, or WebKit in RTL. | Take over Shift+Arrow, PageUp and PageDown in every engine. Take over Left and Right in RTL in every engine, so one code path is tested; this is wider than the measured WebKit-only difference. Leave plain arrows, Home and End native. | 6 |
| OD-7 | **Cancellation.** The source ends a drag on `pointercancel` with the current value, and says nothing about lost capture or disabling mid-drag. | A cancel (pointercancel, lost capture, group disabled mid-drag) keeps the last accepted value, ends the session, and emits one `ui-change-end` with reason `cancel`. Disconnect emits nothing. | 7 |
| OD-8 | **Press service.** The brief asks for the shared press service. `press.ts` models activation (click authority, `ui-press`), which a slider does not have. | Do not use `press.ts`. Use `gesture.ts` `trackPointer`, which supplies capture and a clean cancel. | 6 |
| OD-9 | **`data-ui-dragging`.** The registry owner is drag and drop. A thumb being moved by a pointer is the same kind of fact. | Reuse `data-ui-dragging="true"` on the thumb and extend the registry's owner text to include a slider thumb. No new name. | 8 |
| OD-10 | **Label click.** WebKit does not focus a range input when its `<label>` is clicked. The source handles this with a label click listener. The label is a form-family part. | The slider adds a `click` listener on its label part that focuses the first enabled thumb. This is measured as a WebKit difference in SLIDER-112. | 5 |
| OD-11 | **Group disabled versus thumb disabled.** Both use the native `disabled` attribute. The controller must not own a host's disabled state. | The controller writes `disabled` on a thumb only while the group is disabled, records that it did so, and removes it only if the attribute still equals its write. A host-authored thumb `disabled` is never removed by the controller. | 5 |
| OD-12 | **Invalid state and the form.** Form contract R2-1 puts `aria-invalid` on the group surface. The source puts it on each input. | Accept R2-1 as written: the slider passes its root as the surface. Mirroring `aria-invalid` onto each thumb is possible but needs a `validation()` read after each projection. I recommend not doing it now. | 5, 4 |
| OD-13 | **Output `for` attribute.** It is a space-separated list of IDs, not ARIA. | Write it through `life.tokens`, as decision D-068 says for ARIA reference lists. I am extending that rule to a native IDREF list. | 5 |
| OD-14 | **Extension attributes on non-root parts.** `data-ui-orientation` and the `disabled` token are applicable on track, fill and output too. | Project them on those parts, as the source exposes `data-orientation` and `data-disabled` on each. No new names. | 8 |
| OD-15 | **Direction.** The source reads direction from the locale provider. Native range behaviour follows the computed `direction`. | Read the computed `direction` of the root (from `dir` or CSS), at each keyboard event and pointer session, and on `refresh()`. An ancestor `dir` change without a refresh is not observed. | 6 |
| OD-16 | **NumberField-bound thumbs.** Source `Slider.tsx` binds a `NumberField` to a thumb by slot. That family is not in this assignment. | Out of scope. Disposition is host composition: a host number input writes through the public `setThumbValue` command. No implementation here. | 3, 13 |
| OD-17 | **Vertical geometry evidence.** The unstyled fixture gives a track zero height, because every child is absolutely positioned. Vertical drag needs a measurable track. | Fixture content may include an in-flow `<svg width height>` inside the track, sized by its native attributes. That is content, not a style. If the orchestrator rejects it, vertical pointer geometry becomes an evidence gap (SLIDER-115). | 11 |
| OD-18 | **Structural invalid input.** The source renders thumbs from children and derives the value length from the value array. Those can disagree. | A thumb count that differs from the value array length, a thumb outside the track, or a missing track is invalid structure: `reportError`, `data-ui-ready="false"`, retry on a corrected structure. | 2, 3 |
| OD-19 | **`data-ui-root` composition.** The slider root is also the form field wrapper, so two lifetimes write `data-ui-root`. | Follow the select precedent (select contract section 7.5): the form-field lifetime attaches first, the slider writes `data-ui-root="slider"` last. | 5 |
| OD-20 | **Label part ownership.** The slider's source `Label` is not in the slice or the assignment's owned parts. | The label is the form family's `label` part (native `<label>` or any element), and the slider only reads its ID. | 2, 13 |
| OD-21 | **Output children.** The source lets a render prop replace the formatted text. | Not supported: the output text is controller-owned and replaced on each accepted change. Custom text needs a host-rendering protocol, which is not in this assignment. | 3 |
| OD-22 | **Touch.** The source has `touch` event handlers as well as pointer handlers. | Pointer events only, with `touch-action: none` on the track and thumbs. A touch-only browser path is an evidence gap, recorded in SLIDER-136. | 6, 13 |

I checked the frozen-state hashes against the assignment before drafting. Brief `docs/component-kit/components/slider.md` is `09ae4ad382730a6b909a186b23ba0b8835df693e174e7847eabfa46c72d4dbbe`. Conventions are `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010`. Shared rules are `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851`. Browser tests are `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149`. The worktree HEAD is `e5afc20`, which matches the assignment base.

## 1. Identity and authority

| Item | Value |
| --- | --- |
| Family ID, public name | `slider`, Slider |
| Tag | `ui-slider` (one custom element, the root of the composite) |
| Owned parts | `Slider` (root), `SliderTrack` (`track`), `SliderFill` (`fill`), `SliderThumb` (`thumb`), `SliderOutput` (`output`) |
| Parts used from other families | `label` and `description` from form (native label and text), `error` from form, if a host supplies one |
| Contract revision / hash | revision 1 / not hashed (assignment `slider` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` |
| Conventions | `packages/design-system/docs/implementation/conventions.md`, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` |
| Brief | `docs/component-kit/components/slider.md`, sha256 `09ae4ad382730a6b909a186b23ba0b8835df693e174e7847eabfa46c72d4dbbe` |
| Repository base commit | `e5afc202a4df24a1eda476375ee42ec14eaec95e` (branch `comp/slider`) |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` (react-aria-components 1.22.1, react-aria 3.53.1, react-stately 3.51.0) |
| Source slice | `packages/design-system/docs/implementation/slices/slider.json` (10 seed symbols, 48 records, 489 field rows, `unresolvedSeeds` empty) |
| Dependencies | `form` at base commit `e5afc20`: `src/behaviours/form/` (`attachField` with the revision 2 `group` option, `observeFormValidation`, `formOf`, `observeFormReset` via `src/internal/field.ts`) and the frozen contract `contracts/form.md`. `src/internal/*` shared services, read only |
| Capabilities (assignment) | K05 roving focus (not used; tab order is native), K07 controlled and uncontrolled values, K09 range selection (one or several values), K13 form submission, reset and restoration, K19 locale formatting, K21 pointer movement and bounded adjustment, K29 public state projection |

### 1.1 Source symbols and links

Every symbol in the slice is one of these declarations:

- `Slider`, `SliderTrack`, `SliderFill`, `SliderThumb`, `SliderOutput` and their props, context and render-prop types. Source: [Slider.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Slider.tsx).
- `SliderState`, `SliderProps` (stately), `useSliderState`. Source: [useSliderState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/slider/useSliderState.ts).
- `AriaSliderProps`, `useSlider`, `SliderThumbProps` (aria), `AriaSliderThumbProps`, `useSliderThumb`. Source: [useSlider.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/slider/useSlider.ts) and [useSliderThumb.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/slider/useSliderThumb.ts).
- Keyboard and move helpers that the thumb relies on: [useMove.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useMove.ts). I read it in full, including its keyboard branch and its pointer lifecycle.
- The value snapping helper: [react-stately utils/number.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/utils/number.ts).

Audit sections: "Slider" under "Actions and form controls", "Public DOM state vocabulary", "Machine and adapter requirements", "Shared contracts" (value ownership, interaction and focus, forms, styling, composition) and the C16 evidence entry.

### 1.2 Implementation level

| Variant | Level (shared rules section 2) | Notes |
| --- | --- | --- |
| A bare `<input type="range">` with no `ui-slider` around it | 1 native primitive | No code. It has no track press, no fill, no output and no multiple thumbs. Documented as the simple native case. |
| `ui-slider` with one thumb (scalar) | 4 composite interaction | The same controller as the multi-thumb case. One thumb is a legal configuration, not a separate component. |
| `ui-slider` with two or more thumbs | 4 composite interaction | Coordinated ordering, neighbour bounds, track press target selection, one value array. |

The assignment's "1 native scalar; 4 coordinated multiple thumbs" is kept. The level 1 case is the bare input, and the element is needed as soon as any part of the source behaviour (track press, drag, fill, output) is wanted.

## 2. Public anatomy

### 2.1 Markup

The brief's markup, with the `data-ui-key` that OD-1 requires:

```html
<label id="price-label">Price range</label>
<ui-slider aria-labelledby="price-label">
  <output data-ui-part="output"></output>
  <div data-ui-part="track">
    <div data-ui-part="fill"></div>
    <input data-ui-part="thumb" data-ui-key="minimum" type="range" name="minimum" aria-label="Minimum price">
    <input data-ui-part="thumb" data-ui-key="maximum" type="range" name="maximum" aria-label="Maximum price">
  </div>
</ui-slider>
```

The host writes `type="range"` on each thumb. The controller does not write `type`. A thumb whose `type` is not `range` is invalid structure (OD-18).

### 2.2 Plain-JavaScript initialisation

```html
<script type="module">
  import '/build/elements/slider.js';
  const slider = document.querySelector('ui-slider');
  slider.options = {
    defaultValue: [20, 80],
    minValue: 0,
    maxValue: 100,
    step: 1,
    formatOptions: { style: 'percent' }
  };
  slider.addEventListener('ui-value-request', (event) => {
    // Return control to the host here: preventDefault() refuses an uncontrolled change.
    if (event.detail.value[0] > event.detail.value[1]) event.preventDefault();
  });
  slider.addEventListener('ui-change-end', (event) => {
    save(event.detail.value);
  });
</script>
```

`/build/elements/slider.js` is the browser-build entry (decision D-002). The package export is `./elements/slider` (the orchestrator adds it at integration). Behaviour without the element: `import { attachSlider } from '…/behaviours/slider'` and `attachSlider(root, options)`, where `root` is a connected element with the same parts. Direct attachment takes `onValueRequest`, `onValueChange` and `onChangeEnd` callbacks in its options. A callback returning `false` from `onValueRequest` refuses an uncontrolled change, as conventions section 4 requires.

### 2.3 Parts, identities and nesting

| Part | Count | Element and selector | Identity | Missing or duplicate |
| --- | --- | --- | --- | --- |
| Root | one | the `ui-slider` element | the element | Not a part. |
| `track` | exactly one | `[data-ui-part="track"]` | none | Missing: invalid structure (OD-18). Duplicate: invalid. |
| `thumb` | one or more | `input[data-ui-part="thumb"]` inside the track | `data-ui-key`, unique and non-empty in the instance | Missing key or duplicate key: invalid input (`CollectionError` in direct attachment, `reportError` on the element). Outside the track: invalid structure. |
| `fill` | zero or one | `[data-ui-part="fill"]` inside the track | none | Duplicate: invalid. Absent: no fill geometry is written. |
| `output` | zero or one | `[data-ui-part="output"]` anywhere in the root | none | Duplicate: invalid. Absent: no output. |
| `label` | zero or one (form family) | `[data-ui-part="label"]` | its `id`; generated with `generateId` when missing | Read only. |

Scoping is by `owned` and `part` from `src/internal/controller.ts`. A nested `ui-*` element or `[data-ui-root]` boundary is excluded from every query, so a slider inside another composite never captures its parts. The track and thumbs are queried with `owned()`, which keeps the search inside this instance.

Thumb order is the document order of the thumb parts in the track. That order is the thumb index used in the value array. Reordering thumbs in the DOM is a structure change: the element reattaches (section 7.3), and the new order defines the new index.

### 2.4 Element lifecycle (base class)

`UiSliderElement` extends `UiElement<SliderOptions, SliderHandle>` in `src/elements/slider.ts`, registered as `ui-slider`. Its declarations:

- `static attributeOptions`: `disabled` (boolean), `orientation` (enum `horizontal`, `vertical`), `min-value` (number), `max-value` (number), `step` (number), `fill-offset` (number), `locale` (string). Scalar attributes map to one option each. `value` and `default-value` are not attributes: they are a number or an array, so they are structured options.
- `static observedSubtreeAttributes`: `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-errormessage`, `dir`, `lang`. The base already observes `id`, `disabled`, `data-ui-part`, `data-ui-key`, `label`, `for`, `name`. The thumb's `value`, `min`, `max`, `step`, `style`, `tabindex` and `aria-*` attributes that the controller writes are **not** observed (conventions section 6).
- `protected structure()`: `[track, fill-or-null, output-or-null, ...thumbs-with-keys]`. A change in any identity reattaches.
- `protected partsComplete()`: the track is present and there is at least one thumb.
- `protected attachController(options)`: `attachSlider(this, options)`.
- `protected eventOptions()`: `{onValueRequest, onValueChange, onChangeEnd}`, each a function calling `emit(this, name, detail)` and returning its boolean.
- `protected preserve(handle, options)`: returns the internal field `restoredValues` (section 7.4), not a public option.

Readiness is the base's: `data-ui-ready="false"` while waiting for parts or after an invalid structure, `"true"` after the first successful reconciliation.

### 2.5 Missing and invalid input

| Input | Result |
| --- | --- |
| No track, or a second track | Invalid structure: `reportError`, `data-ui-ready="false"`. Fixing the markup retries (base behaviour). |
| No thumb | Waiting: not ready. Adding a thumb retries. |
| A thumb with no `data-ui-key`, or two with the same key | Invalid input: `reportError`, not ready. Direct attachment throws `CollectionError`. |
| A thumb outside the track | Invalid structure. |
| A thumb whose `type` is not `range` | Invalid structure. |
| `value` array length different from the thumb count (after options are applied) | Invalid structure in attachment. An options update that makes the lengths differ is refused and throws (base restores the last accepted snapshot, D-038). |
| `value` or `defaultValue` given as a number with more than one thumb | `TypeError` at attachment (scalar shape needs one thumb). |

## 3. API mapping

The source names are in the slice. Each member gets one row. "Element" means the `ui-slider` element; "handle" means the object returned by `attachSlider`, which the element delegates to.

### 3.1 Slider props (`SliderProps` and `AriaSliderProps`)

| Source member | Keel surface | Type and allowed values | Default | Initial, update and reset semantics | Owner and reflection | Requirement IDs |
| --- | --- | --- | --- | --- | --- | --- |
| `value` | `options.value` | `number` or `number[]` (one per thumb); `undefined` means uncontrolled | omitted | Controlled when not `undefined` (fixed per attachment; shape fixed too). A controlled value is normalised by `restrictValues` (section 4.3). `null` is `TypeError`. | The host owns it. The DOM reflects the accepted value on each thumb `input.value` and the output text. | 001, 007, 012, 101 |
| `defaultValue` | `options.defaultValue` | `number` or `number[]` | omitted | Uncontrolled starting value and reset baseline. Changing it after attachment changes the reset baseline only, not the current value. | The controller owns the thumb `value` attribute, which mirrors the baseline (section 5.2). | 001, 008, 119 |
| `minValue` | `options.minValue` / `min-value` | finite number | `0` | Updates re-snap accepted values silently (SD-13). `minValue > maxValue` is `TypeError`. | Readout; the thumb bounds are derived from it and the neighbours. | 003, 141 |
| `maxValue` | `options.maxValue` / `max-value` | finite number | `100` | As `minValue`. | As `minValue`. | 003, 141 |
| `step` | `options.step` / `step` | finite number greater than zero | `1` | `step <= 0` or not finite is `TypeError`. Snapping base is each thumb's lower bound (section 4.2). | The thumb `step` attribute mirrors it. | 003 |
| `orientation` | `options.orientation` / `orientation` | `'horizontal'` or `'vertical'` | `'horizontal'` | Changes positions, the fill axis, track press mapping and the `aria-orientation` of thumbs. Keyboard mapping is orientation independent (section 6.2). | `data-ui-orientation` on root, track, fill and output (OD-14). `aria-orientation` on each thumb. | 002, 115, 134 |
| `isDisabled` | `options.disabled` / `disabled` | boolean | `false` | Group disabled. Combines with each thumb's own disabled (OD-11). Mid-drag disabling is a cancel (OD-7). | `data-ui-state` token `disabled` on root, track, fill and output. `disabled` on each thumb only while the group is disabled (OD-11). | 124, 125 |
| `formatOptions` | `options.formatOptions` | `Intl.NumberFormatOptions` (structured, option only) | `{}` | Changing it re-renders the output and every `aria-valuetext`. | Output text and `aria-valuetext` projections. | 113, 114 |
| `label` (React node) | Not a prop. The form family's `label` part, outside the slider's own logic | host markup | none | The label's `id` is referenced by the root's `aria-labelledby`. | The root `aria-labelledby` is owned (section 5.1). A label click focuses the first enabled thumb (OD-10). | 009, 112 |
| `aria-label` | host attribute on the root | string | none | Host authored. Names the group. | Read only. | 009 |
| `aria-labelledby` | host attribute on the root, plus controller tokens | space-separated IDs | none | The host's tokens are kept. The controller adds the label's ID with `life.tokens`. | Root (owned tokens only). Thumbs take the root label ID plus their own name (section 5.2). | 009 |
| `aria-describedby` | host attribute on the root | space-separated IDs | none | Host tokens kept. Passed to each thumb in addition to the form description and error IDs. | Root host attribute. Thumbs (owned tokens). | 009 |
| `aria-details` | host attribute on the root | space-separated IDs | none | As `aria-describedby`. | As `aria-describedby`. | 009 |
| `id` | host attribute on the root | string | none | Host authored; the controller never writes it on the root. | Read only. | 010 |
| `onChange` | `ui-value-request` event, and `onValueRequest` in direct attachment | `SliderRequest` (section 4.5) | not applicable | Fired for each proposed change, including pointer and keyboard. Cancelable. | Element events. | 005, 007, 012 |
| `onChangeEnd` | `ui-change-end` event (new name), and `onChangeEnd` in direct attachment | `SliderChange` (section 4.5) | not applicable | Fired once per completed adjustment (section 7). | Element events. | 005 |
| `children` | host content | nodes | none | The root's children are the parts. | n/a | 010, 011 |
| `slot`, `dir`, `lang`, `hidden`, `inert`, `translate` | host attributes | native | none | Host authored. `dir` also drives direction (OD-15). `lang` drives the locale (section 4.4). | Read only, except `dir` and `lang` are observed. | 010, 131 |
| `className`, `style`, `render` | framework-only | function or string | none | No React rendering. Appearance is the host's CSS on the parts. | none | not applicable (source-only, appearance) |
| `suppressHydrationWarning` | framework-only | React-only flag | none | Not applicable outside React. | none | not applicable |

### 3.2 Inherited DOM and global members (grouped)

The source `SliderProps` extends `GlobalDOMAttributes<HTMLDivElement>`. These are grouped by what they do in Keel.

| Group | Members | Keel disposition |
| --- | --- | --- |
| G1 Native attributes passed through | `id`, `dir`, `lang`, `hidden`, `inert`, `translate`, `slot`, `title`, `tabindex` (not used on the root) | Native, host authored. The controller reads `dir` and `lang`; it never writes them. |
| G2 React-only props | `className`, `style` (as a function), `render`, `children` as a function, `suppressHydrationWarning`, `ref` | Framework-only. The base has no React adapter in this phase. |
| G3 Mouse, touch and pointer event props | `onMouseDown` to `onMouseOver`, `onTouchStart` to `onTouchCancel`, `onPointerDown` to `onPointerCancel`, `onPointerEnter` and `onPointerLeave`, `onGotPointerCapture` and `onLostPointerCapture` (with `Capture` variants) | Native DOM events on the host, not React props. The controller listens to `pointerdown`, `pointermove`, `pointerup`, `pointercancel` and `lostpointercapture` on the thumbs and track through `gesture.ts` (OD-22: no touch events). |
| G4 Other DOM event props | `onClick`, `onAuxClick`, `onContextMenu`, `onDoubleClick`, `onScroll`, `onWheel`, `onAnimation*`, `onTransition*` | Native DOM events on the host. The controller does not listen to them except `click` on the label (OD-10). Animation and transition events are not used. |

### 3.3 Slider output, track, fill and thumb props

| Source member | Keel surface | Type and allowed values | Default | Initial, update and reset semantics | Owner and reflection | Requirement IDs |
| --- | --- | --- | --- | --- | --- | --- |
| `SliderTrackProps.onHoverStart` / `onHoverEnd` / `onHoverChange` (`HoverEvents`) | Not a prop | native | none | Not implemented. Hover is `:hover` in CSS (section 8, K29). | none | not applicable (native pseudo-class) |
| `SliderTrackProps.className`, `style`, `render`, `children` | framework-only, see G2 | none | none | none | none | not applicable |
| `SliderTrackRenderProps` (`isHovered`, `orientation`, `isDisabled`, `state`) | Readouts through CSS state (`data-ui-orientation`, `data-ui-state`) and `:hover` | none | none | none | Section 8. | 009, 124 |
| `SliderFillProps.offset` | `options.fillOffset` / `fill-offset` | finite number, clamped to `[minValue, maxValue]` | `minValue` | Source: `clamp(offset, thumb0.min, thumb0.max)`. Single-thumb fill starts at `offset`; multi-thumb fill spans first to last thumb. | Derived geometry, owned by the controller (section 9). Not a value owner. | 116, 139 |
| `SliderFillRenderProps` (`isHovered`, `orientation`, `isDisabled`, `state`) | Readouts through CSS state, as track | none | none | none | Section 8. | 116 |
| `SliderOutputProps` (`RenderProps<SliderRenderProps,'output'>`, `GlobalDOMAttributes<HTMLOutputElement>`) | Output part text, `for`, `aria-live` (section 5.3) | host attributes plus controller text | formatted value | Text is controller-owned. Source `children` override is not supported (OD-21). | Output: text, `for` tokens, `aria-live="off"`. | 009, 113 |
| `SliderThumbProps.index` (default 0) | Position in tree order. Identity is `data-ui-key` (OD-1). | integer `≥ 0`, read only | tree order | Cannot be set. Thumbs are indexed by position. | Read only. | 001, 004 |
| `SliderThumbProps.isDisabled` | The thumb's native `disabled` attribute (host authored) | boolean (native) | `false` | Per-thumb disabled. Combines with group disabled (OD-11). | Host attribute. `:disabled` in CSS. | 003, 125 |
| `SliderThumbProps.orientation` (deprecated) | Slider `orientation` option | `'horizontal'` or `'vertical'` | `'horizontal'` | Deprecated in source; Keel has one orientation per slider. | Slider root. | 002 |
| `SliderThumbProps.isRequired` (deprecated) | Not supported. A range input has no `required` constraint. | none | none | Not applicable: no native constraint exists for range inputs. | none | not applicable |
| `SliderThumbProps.isInvalid` / `validationState` (deprecated) | Form field `invalid` option (`FieldSettings.invalid`) on the slider, and the form's `validate` | boolean | `undefined` | Controlled invalid through the field. Displayed on the root (OD-12). | Root (`data-ui-state` `invalid`, `aria-invalid`). | 008 |
| `SliderThumbProps.autoFocus` | Native `autofocus` attribute on the thumb (host authored) | boolean | `false` | Native behaviour. The controller does not focus on attach. | Host attribute. | 105 |
| `SliderThumbProps.label` | The thumb's own `aria-label` (host) | string | none | Accessible name is the root label plus this (section 5.2). The `label` React node is the form family's label part. | Read only. | 009 |
| `SliderThumbProps.id` | Native `id` of the thumb (host), or a generated `ui-slider-<n>` ID from `generateId(doc, 'slider')` when missing | string | generated when missing | Controller writes `id` only when it is missing. Removed on destroy when generated. | Controller (generated only). | 009, 127 |
| `SliderThumbProps.name` | The thumb's native `name` (host) | string | none | Submitted with the thumb's value. | Host attribute. | 008 |
| `SliderThumbProps.form` | The thumb's native `form` attribute (host) | string | none | Associates the thumb with a form outside its own ancestor. | Host attribute. | 008 |
| `SliderThumbProps.aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-errormessage` | Thumb host attributes, with owned tokens merged | space-separated IDs or string | none | Host tokens kept; owned tokens added by `life.tokens` (section 5.2). | Thumb. | 009 |
| `SliderThumbProps.inputRef` | Not exposed. The input is in the DOM already, so the host queries it. | none | none | Framework-only: there is no ref in the element model. | none | not applicable |
| `SliderThumbProps.isDragging`, `isHovered`, `isFocused`, `isFocusVisible` (render props) | `data-ui-dragging` (OD-9), `:hover`, `:focus`, `:focus-visible` | none | none | Projected from the session and native focus (section 8). | Thumb. | 005, 105 |
| `SliderThumbRenderProps.state`, `SliderRenderProps.state` | No state object. Readouts and commands (section 3.4) | none | none | Framework-only as an object. | none | 001 |

### 3.4 `SliderState` (stately) and the readouts and commands it becomes

The stately `SliderState` is not public in Keel. Each member becomes either a readout, a command through the public handle, a pure function in `model.ts`, or an internal detail.

| Source member | Keel surface | Type | Semantics | Owner | Requirement IDs |
| --- | --- | --- | --- | --- | --- |
| `values` (read only) | `handle.value` (getter) and `element.value` | `number` or `number[]` (shape rule, section 4.1) | The accepted value. | Controller | 001 |
| `defaultValues` (read only) | `handle.defaultValue` (getter) | same shape | The reset baseline. | Controller | 008 |
| `getThumbValue(index)` | `handle.value` with the key lookup (internal) | number | Value of one thumb by key. | Controller | 001 |
| `setThumbValue(index, value)` | `handle.setThumbValue(key, value)` (command) | `(key: string, value: number) => void` | Proposes a value through the normal request protocol with reason `command`. Snapped and bounded (section 4.2). Refused by an enabled `isEditable` check. | Controller | 005, 012 |
| `setThumbPercent(index, percent)` | `handle.setThumbPercent(key, percent)` (command) | `(key: string, percent: number) => void` | As `setThumbValue`, with `valueOfPercent` first. | Controller | 002 |
| `isThumbDragging(index)` | `handle.isThumbDragging(key)` (getter) | boolean | True while this thumb's session is active. | Machine | 005 |
| `setThumbDragging(index, dragging)` | Not public. Sessions start and end only through pointer and key events. | none | Public setting would bypass the session owner. | Machine | 006 |
| `focusedThumb` (read only) | `handle.focusedThumb` (getter, from `document.activeElement`) | key or `null` | Derived from native focus; never stored. | Native | 105 |
| `setFocusedThumb(index)` | `handle.focusThumb(key)` (command) | `(key: string) => void` | Focuses the thumb's native input, with `focusWithoutScrolling`. | Native | 105 |
| `getThumbPercent(index)` | `valuePercent` in `model.ts` | `(value, min, max) => number` | Fraction of the global span. | Pure | 002 |
| `getValuePercent(value)` | `valuePercent` in `model.ts` | same | Fraction of the global span. | Pure | 002 |
| `getThumbValueLabel(index)` | `handle.formattedValue(key)` (getter) | string | Formats one thumb's value (for `aria-valuetext`). | Pure plus locale | 113 |
| `getFormattedValue(value?)` | `handle.formattedValue` (getter) and output text | string | Formats the whole value (section 4.4). Empty array gives `''`. | Pure plus locale | 113, 114 |
| `getThumbMinValue(index)` | `handle.thumbBounds(key).min` (getter) | number | Lower bound: `minValue` for the first thumb, else the previous thumb's value. | Pure | 004 |
| `getThumbMaxValue(index)` | `handle.thumbBounds(key).max` (getter) | number | Upper bound: `maxValue` for the last thumb, else the next thumb's value. | Pure | 004 |
| `getPercentValue(percent)` | `model.ts` `valueOfPercent` | `(percent, min, max, step) => number` | Converts a track fraction to a value on the global grid, clamped. Used by the track press. | Pure | 003 |
| `isThumbEditable(index)` / `setThumbEditable(index, editable)` | Not public. Editability is `!(group disabled || thumb disabled)`, derived each time. | boolean | Internal. | Controller | 124, 125 |
| `incrementThumb(index, stepSize?)` | `handle.incrementThumb(key, stepSize?)` (command) | `(key: string, stepSize?: number) => void` | Adds `max(stepSize, step)` and snaps on the global grid, then through the neighbour bounds (source parity). | Controller | 107 |
| `decrementThumb(index, stepSize?)` | `handle.decrementThumb(key, stepSize?)` (command) | as above | As above, subtracting. | Controller | 107 |
| `step` (read only) | `handle.step` (getter) | number | The step. | Controller | 003 |
| `pageSize` (read only) | `handle.pageSize` (getter) | number | Section 6.3. | Pure | 107 |
| `orientation` (read only) | `handle.orientation` (getter) | `'horizontal'` or `'vertical'` | | Controller | 002 |
| `isDisabled` (read only) | `handle.disabled` (getter) | boolean | Group disabled. | Controller | 124 |

### 3.5 Commands and readouts on the handle

`attachSlider(root, options)` returns a `SliderHandle` with:

- `update(options)`: replaces the complete snapshot. Omitted fields take their defaults (section 7.2).
- `refresh()`: reconciles ordinary DOM changes (thumb `disabled`, names, labels) without changing the snapshot. `refresh({viewRevision})` is not used: the slider has no host-rendered view.
- `destroy()`: idempotent (section 7.3).
- Readouts: `value`, `defaultValue`, `step`, `pageSize`, `orientation`, `disabled`, `formattedValue`, `focusedThumb`, `thumbBounds(key)`, `isThumbDragging(key)`.
- Commands: `setThumbValue(key, value)`, `setThumbPercent(key, percent)`, `incrementThumb(key, stepSize?)`, `decrementThumb(key, stepSize?)`, `focusThumb(key)`. Each is a request with reason `command`, except `focusThumb`.

The element proxies these through `this.handle` (conventions section 6), and it exposes `value`, `formattedValue`, `pageSize`, `orientation` and `disabled` as getters.

## 4. Value channels, shape and form contract

### 4.1 Shape and ownership

A slider has one value channel: the thumb values. Its shape is decided at attachment and fixed for the attachment (conventions section 4, shared rules section 7).

- **Scalar shape:** `value` or `defaultValue` is a number. Exactly one thumb is allowed. Requests and events carry a number.
- **Array shape:** `value` or `defaultValue` is an array, or neither is given. One entry per thumb, in thumb order. Requests and events carry an array of that length.
- A mix (scalar `value` and array `defaultValue`, or the reverse) is `TypeError`.
- A `null` or non-number entry is `TypeError`. `NaN` and infinities are `TypeError` (SLIDER-101).

Controlled mode is `value !== undefined` at attachment. `null` is not a valid controlled value for this channel (the type does not permit it), so it is rejected rather than treated as empty.

### 4.2 Snapping and bounds (the value policy)

The policy lives in `src/behaviours/slider/model.ts` as pure functions with no DOM access. It ports the source algorithm exactly rather than reusing `snapToStep` from `src/internal/locale.ts`. The shared helper clamps before rounding, while the source rounds first and then clamps to the bounds. I have not proven that they agree for every neighbour case, so the port is used and SLIDER-003 includes the boundary table that would show any divergence.

- `thumbBounds(values, index, min, max)`: the lower bound is `min` for index 0, else `values[index - 1]`. The upper bound is `max` for the last index, else `values[index + 1]`. These use the other thumbs' current accepted values, as the source does.
- `snapThumb(value, lower, upper, step)`: the source's `snapValueToStep(value, lower, upper, step)`. The snapping base is `lower`. Rounds to the nearest step (a half step rounds up for a positive remainder), then clamps to `lower`, and if the result is above `upper` it becomes `lower + floor((upper - lower) / step) * step`. Precision is fixed with the source's `roundToStepPrecision`.
- `restrictValues(values, bounds)`: the normalisation applied to every controlled or restored value. Each entry is snapped with `snapThumb`, using as its neighbours the **original** array's entries, not the already-snapped ones (source `restrictValues`). For example `[80, 20]` with `min 0`, `max 100` gives `[20, 80]`, not `[20, 20]`.
- `valueOfPercent(percent, min, max, step)`: `clamp(round((percent × (max − min)) / step) × step + min, min, max)`, using the global bounds (source `getPercentValue` and `getRoundedValue`). The result is then snapped again through `thumbBounds` before a request.
- `percentOfValue(value, min, max)`: `(value − min) / (max − min)`. Zero span gives zero, not `NaN`, as a guard (decision, source has no guard).

### 4.3 Channel summary

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Thumb values (one channel, one entry per thumb) | `options.value` (number or array) | `defaultValue`; else each thumb's `value` attribute; else `minValue` | `ui-value-request` with the full value and `index` and `key` of the thumb being changed. Cancelable. | Controlled: only a later `options.value` (host). Uncontrolled: a change that is not cancelled becomes the accepted value, followed by `input`, `change` (when value changed) and `ui-value-change`. | Native form reset restores each thumb to its `value` attribute, which equals the baseline (section 5.2). The controller then reconciles to the baseline (section 7.1). | Each enabled thumb with a `name`: `[name, input.value]` in thumb order (section 4.6). |
| Output text | none (derived) | none | none | Rewritten on every accepted change and every `formatOptions` or `locale` change. | Follows the value. | Not submitted (`output` is not a submittable element). |
| Fill and thumb geometry | none (derived) | none | none | Rewritten with the value. | Follows the value. | none |
| Invalid (display) | `options.invalid` (form field setting) | `undefined` (not controlled) | none | The host sets it. | Unchanged by reset (form contract 4.7). | not submitted |
| Server errors | `validationErrors` (through the form) | none | none | The host supplies a snapshot (form). | Cleared by form reset (form contract 4.2.1). | not submitted |

Edit buffer versus committed value: there is no edit buffer. A slider's value is committed at each step. The "draft" of a drag is the session position (section 7.1), which is not a value owner.

Focus versus selection: focus moves to the thumb whose value changed by track press or pointer press (SLIDER-105). Focus does not change the value.

### 4.4 Formatting and locale

- Locale: the `locale` option, else the nearest `lang` (`localeOf(root)` in `src/internal/locale.ts`), else the document's, else the browser's. This is the same order the shared helpers use.
- Number formatter: `numberFormatter(locale, formatOptions)` from `src/internal/locale.ts`, which wraps `@internationalized/number` `NumberFormatter`. The `formatRange` member exists in the installed `@internationalized/number` 3.6.9 (`dist/types/src/NumberFormatter.d.ts`), so the two-value output uses it. The three-or-more output joins with `Intl.ListFormat` of type `unit`, as the source does.
- Zero values: `formatOptions` is applied as given. There is no special case for zero.
- Output text: one value gives `format(v)`; two values give `formatRange(a, b)`; three or more give the list of `format(v)` joined with the unit list; an empty array gives `''`.
- `aria-valuetext` of a thumb: `format(v)` for that thumb's value alone.

### 4.5 Event details

| Event | Cancelable | Detail | Reasons | Notes |
| --- | --- | --- | --- | --- |
| `ui-value-request` (registered) | yes | `{value, index, key, reason, originalEvent?}` | `pointer`, `touch`, `pen`, `keyboard`, `native`, `reset`, `command` | Fires once per proposed change. A pointer drag fires one per accepted-or-rejected step where the snapped value changed. A press with no movement fires none. Refusal by `preventDefault()` (element) or `false` (direct) leaves an uncontrolled value unchanged. Controlled refusal is the host's own choice. |
| `ui-value-change` (registered) | no | `{value, index, key, reason}` | as above, without `command` refusal | Fires after an accepted **uncontrolled** change only. Never for controlled acceptance and never for `update()`. |
| `ui-change-end` (**new, Issue OD-4**) | no | `{value, index, key, reason}`, reason adds `cancel` | as above, plus `cancel` | Fires once per completed adjustment: pointer release, cancel, or one key press. It fires even when the value did not change (source parity, for example a Home key at the lower bound). Registered only after the orchestrator decides. |
| `input` (native) | not applicable | native `Event` | not applicable | Dispatched on the thumb, bubbling, for each accepted change the controller makes (OD-5). |
| `change` (native) | not applicable | native `Event` | not applicable | Dispatched on the thumb once at the end of an adjustment, only when the accepted value changed during it (OD-5). Native key steps produce their own `input` and `change`, as measured (section 6.2). |

`SliderRequest` and `SliderChange` are the detail types above, with `value` typed as `SliderValue = number | readonly number[]`.

### 4.6 FormData entries and encodings

| Case | Entries contributed |
| --- | --- |
| Enabled thumb with `name="minimum"` and value 20 | `["minimum", "20"]` (the value of the input, which the controller keeps equal to the accepted value) |
| Two thumbs with the same `name` | Two entries, in thumb order (repeated names are allowed; native behaviour) |
| A thumb without `name` | No entry (native behaviour) |
| A thumb with `disabled` (host or group) | No entry |
| A thumb outside the form with `form="id"` | Its entry, in tree order of association (native behaviour) |
| `output` | None: `output` is not submittable |
| Group disabled | No entries at all |
| Reset | The reset values after the reset task (section 7.1) |

Numbers are encoded as the input's value string, which the browser produces from the number after step and bound sanitisation. The controller only writes values that are already snapped and in bounds, so the string the browser produces equals the accepted value's string. A test for a fractional step (SLIDER-008) checks this.

`required` and constraint validation are not used. Range inputs have no required constraint, so `validate` and `invalid` (form field) are the only validity sources. In `aria` validation mode the native constraints are not evaluated, as the form contract (A-8) says.

### 4.7 Form field composition

The root is the field surface, through `attachField` from `src/behaviours/form/field.ts` in group mode (form contract revision 2, R2-1):

```ts
attachField<number[]>(root, {
  group: { surface: root, items: () => thumbs },   // thumbs in tree order, re-read each observation
  names: thumbs.map((t) => t.name).filter(Boolean),
  source: {
    value: () => accepted,                          // current accepted values
    baseline: () => defaults,                       // the reset baseline
    equals: arraysEqual,
    isEmpty: (v) => v.length === 0
  },
  events: 'native',
  validate, invalid, validationBehavior
});
```

The field receives the thumbs' native `input`, `change` and `focusout` events, delegated on the root (R2-1). It therefore sees the events the controller dispatches (OD-5). The field owns dirty, touched, empty, validation, server errors and the `aria-invalid` on the surface. The slider owns everything else.

Reset ordering: the form's `reset` event leads to two tasks, the slider's reset and the field's reset observation. The slider registers its `observeFormReset` before `attachField`, so the slider's task runs first and the field samples the reset values (SLIDER-008). This ordering is a requirement on the implementation and is tested.

## 5. DOM ownership and semantics

### 5.1 Ownership table

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| `ui-slider` root | children, `id`, `class`, `dir`, `lang`, `hidden`, `inert`, `slot`, `aria-label`, `aria-labelledby` (host tokens), `aria-describedby` (host tokens), `aria-details`, `disabled` (attribute, option source) | `role="group"` only if absent, `aria-labelledby` owned tokens (label ID) via `life.tokens`, `aria-describedby` owned tokens (form description and error) via `life.tokens`, `aria-invalid="true"` (form, while displayed invalid), `data-ui-root="slider"` (written last, OD-19), `data-ui-ready` (element), `data-ui-state` (merged tokens), `data-ui-orientation` | Not applicable (no native control) | Attributes restored conditionally (section 7.3). `role` removed if the controller wrote it. |
| `track` | everything except owned style | `style` `position` and `touch-action` (section 9), `data-ui-orientation`, `data-ui-state` (`disabled`) | none | Properties restored conditionally. |
| `fill` | everything except owned style | `style` (section 9), `data-ui-orientation`, `data-ui-state` (`disabled`) | none | As track. |
| `thumb` (native `input type="range"`) | `name`, `form`, `id`, `data-ui-key`, `aria-label`, `aria-describedby` (host tokens), `aria-details` (host tokens), `aria-errormessage`, `autofocus`, `disabled` (host), listeners | `min`, `max`, `step` (from neighbour bounds and step), `value` attribute (the baseline, section 5.2), `value` property (accepted value), `aria-orientation`, `aria-valuetext`, `aria-labelledby` (owned tokens: root label ID, and the thumb's own ID when it has an `aria-label`), `aria-describedby` (owned tokens for form description and error), `disabled` (only while group disabled, OD-11), `id` (generated only), `style` (section 9), `data-ui-dragging="true"` while its session runs (OD-9) | Value, focus, editing, the native key stepping, form submission, validity flags | Attributes and style conditionally restored. The `value` attribute is restored to its original presence and value only if it still equals the last write. |
| `output` | `name` (not submitted), `id`, `class`, children (replaced, OD-21) | text (`setText`), `for` (owned tokens, OD-13), `aria-live="off"`, `data-ui-orientation`, `data-ui-state` (`disabled`) | none | Text restored only if it still equals the last write. `for` and `aria-live` restored conditionally. |
| `label` (form) | everything | `id` only if it lacks one (generated) | label activation (native), plus the controller's click listener (OD-10) | Generated `id` removed on destroy if unchanged. |

Conditional restoration is `life.attr`, `life.style`, `life.tokens` and `life.restoreAttrs` from `src/internal/controller.ts`. Tokens are owned per lifetime (D-068), so a host token added after attachment survives destroy.

Owned text and value writes use `setText` and `setValue`, and write only when different (conventions section 5; D-010 for the Firefox self-mutation).

### 5.2 Thumb attributes in detail

- **`min`, `max`, `step`.** Written on every reconciliation. `min` is the thumb's lower bound and `max` its upper bound (section 4.2). A thumb's native step base is its `min`, so native steps and the source's snapping share a grid. I measured native End at the largest aligned value below `max` (0 to 95, step 10 gave 90), the same value the source gives.
- **`value` attribute.** Written as the thumb's **baseline** (the resolved default for that thumb). Native reset restores the `value` attribute, so after a native reset the browser holds the baseline. The controller then reconciles to the baseline (section 7.1). The host's own `value` attribute is read once at first attachment as the default when no `defaultValue` option is given, then rewritten by the controller. Later host changes to it are not observed (SLIDER-119).
- **`value` property.** Set to the accepted value after every accepted change, and set before the `min`/`max` update when the bounds change, so the browser never sanitises a value against stale bounds.
- **`disabled`.** Written `""` only while the group is disabled, and removed on the group becoming enabled or on destroy, but only if the attribute still equals the last write (OD-11). A host-authored `disabled` is left alone, and a thumb that is host-disabled stays disabled when the group is enabled.
- **`aria-labelledby`.** Owned tokens: the root's label ID (the label's `id`, or the root's own ID if there is no label and `aria-label` names the group, as the source does through `groupProps.id`), followed by the thumb's own ID when it has an `aria-label`. This reproduces the source's `"${data.id} ${opts['aria-labelledby'] ?? ''}"` construction, and the thumb's own ID is generated with `generateId` when missing.
- **`aria-describedby` and `aria-errormessage`.** Host tokens, the root's host `aria-describedby` tokens (source parity: `data['aria-describedby']` plus the thumb's own), and the form description and error IDs as owned tokens.

### 5.3 Output

The output part is an `<output>` element, which has an implicit live region. Source sets `aria-live="off"` so drags do not announce every change, and I keep that. The `for` attribute holds the thumb IDs in thumb order, separated by spaces, written through `life.tokens`. Its text is the formatted value (section 4.4). Changing the output text does not change the value: the output has no input of its own and never writes back.

### 5.4 Roles, names and descriptions

- The root is `role="group"` with its label (or `aria-label`). Source parity.
- Each thumb is a native `range` input, so its role is `slider`, with `aria-valuemin` and `aria-valuemax` implied by `min` and `max`, `aria-valuenow` by its value, and `aria-valuetext` written by the controller. `aria-orientation` is written on each thumb (source parity).
- The accessible name of a thumb is the root label followed by the thumb's own `aria-label` (source `useSliderThumb`).
- The accessible description is the host's describedby tokens, the form description, and the error while displayed.
- Invalid state: the root carries `aria-invalid` (OD-12). The thumbs carry `aria-invalid` only if OD-12 is rejected.

### 5.5 Focus and keyboard

- Tab order: native. Each enabled thumb is tabbable in document order. The controller adds no `tabindex` (K05 roving focus is not used).
- Focus on a pointer press: the pressed thumb (on a thumb press) or the closest thumb (on a track press) receives focus, because the controller calls `preventDefault()` on `pointerdown` and then focuses the input itself (source `focusInput`).
- Keyboard: section 6.2.
- Focus indication: the browser's `:focus-visible` on the thumb input. No `data-focus-visible` attribute is written.

## 6. Native-first keyboard and pointer

### 6.1 Measured native behaviour (the evidence)

I measured what a native `<input type="range">` does in each engine before deciding what to take over. The measurements were made with a throwaway Playwright 1.65.1 probe (the version the repository installs), in Chromium, Firefox and WebKit, with real keyboard and mouse input against a plain HTML range input. The probe lives in the scratchpad, `/private/tmp/claude-501/-Users-andy--claude-spares-spare-6k2Ck1/c17bb124-23ca-42a5-8eb0-a74d49c6a618/scratchpad/probe/`, and is not repository code. The source's expected values are derived from the pinned `useSliderThumb` and `useMove` code.

Horizontal range, `min 0`, `max 100`, `step 1`, value 50 (`dir` on the input's ancestor):

| Key | Chromium | Firefox | WebKit | Source expectation | Decision |
| --- | --- | --- | --- | --- | --- |
| ArrowRight, LTR | 51 | 51 | 51 | +1 | Native |
| ArrowLeft, LTR | 49 | 49 | 49 | −1 | Native |
| ArrowUp | 51 | 51 | 51 | +1 | Native |
| ArrowDown | 49 | 49 | 49 | −1 | Native |
| ArrowRight, RTL | 49 | 49 | **51** | −1 (RTL reverses) | **Take over** (WebKit differs) |
| ArrowLeft, RTL | 51 | 51 | **49** | +1 | **Take over** (WebKit differs) |
| ArrowUp / ArrowDown, RTL | 51 / 49 | 51 / 49 | 51 / 49 | +1 / −1 | Native |
| Shift+ArrowRight | 51 | 51 | 51 | +pageSize (10) | **Take over** (all engines differ) |
| PageUp | 60 | 60 | 60 | +pageSize (10) | Native for the global span only; **take over** (below) |
| PageDown | 40 | 40 | 40 | −pageSize (10) | Native for the global span only; **take over** (below) |
| PageUp, neighbour span 20 to 80 | 56 | 56 | 56 | +10 | **Take over**: native uses the span of its own attributes, so this differs |
| PageDown, neighbour span 20 to 80 | 44 | 44 | 44 | −10 | **Take over** |
| Home | 0 | 0 | 0 | the lower bound | Native |
| End | 100 | 100 | 100 | the upper bound | Native |
| Home and End, neighbour 20 to 80 | 20 and 80 | 20 and 80 | 20 and 80 | the neighbour bounds | Native |
| End, `max 95`, `step 10`, value 50 | 90 | 90 | 90 | 90 | Native |

The measurement also found three facts that shape the design:

- Every native key step produces `keydown`, then `input`, then `change`, in all three engines.
- Calling `preventDefault()` on `keydown` stops the native step in all three engines, with no `input` or `change`. So a takeover is safe, and it stops the browser from stepping before the controller has decided.
- A mouse or pointer press on a range input starts a native drag in all three engines, moving the value (value 50 became 71 after a drag of 80 pixels, with `input` events and then `change`). Calling `preventDefault()` on `pointerdown` or `mousedown` stops it in all three engines (value stayed 50, no events). The thumb's own pointer handler must therefore take every press on a thumb.

Vertical orientation is not measured, because the native input is always horizontal and CSS does not rotate it here. The vertical key mapping in the source does not depend on orientation: the arrow keys map the same way as horizontal (section 6.2). The implementation tests it through the sized fixture (OD-17).

### 6.2 Keyboard mapping (decision)

The table is the source's mapping (`useSliderThumb` with `useMove` and `useKeyboard`), and the decision column says who performs it:

| Key | Modifiers | Source step | Keel owner | Note |
| --- | --- | --- | --- | --- |
| ArrowRight | none, LTR | +step | native | Equal in all engines. |
| ArrowRight | none, RTL | −step | **takeover** | Native in WebKit is +step. Taken in every engine (OD-6). |
| ArrowLeft | none, LTR | −step | native | Equal in all engines. |
| ArrowLeft | none, RTL | +step | **takeover** | As ArrowRight. |
| ArrowUp | any orientation | +step | native | Equal in all engines. |
| ArrowDown | any orientation | −step | native | Equal in all engines. |
| ArrowLeft, ArrowRight, Shift | Shift | ±pageSize | **takeover** | Native uses step, so it differs in all engines. |
| PageUp | none | +pageSize | **takeover** | Native span is the thumb's own attribute span, so it differs with neighbours. |
| PageDown | none | −pageSize | **takeover** | As PageUp. |
| Home | none | lower bound of the thumb | native | Equal, including neighbour bounds. |
| End | none | upper bound of the thumb | native | Equal, including the off-grid maximum (section 5.2). |
| Alt, Ctrl or Meta with an arrow, or any other key | any | none | native | Not handled. |

`pageSize` is the source's: `max(snapBase0((maxValue − minValue) / 10, calc + step, step), step)`, where the snapping base is zero and uses the **global** span, not the neighbour span. For 0 to 100 with step 1 it is 10.

Vertical orientation does not change the mapping. Vertical with RTL flips the horizontal arrows, exactly as the source does (the source's `reverseX` depends on direction only). This matches the table above.

A takeover key is handled as follows. The keydown listener on the thumb calls `preventDefault()` and sends `KEY` to the machine. The machine computes the target from the table, through the request protocol, and the controller then performs the same effects as a native step: it writes the value, dispatches `input` and `change`, and emits `ui-change-end`. Native events therefore still occur in the same order (`keydown`, `input`, `change`), so the form field and host listeners see one sequence whichever path ran.

Keys pressed during a pointer session are handled as they would be otherwise. They do not end or alter the session (source parity: the keyboard branch does not check the session).

### 6.3 Pointer mapping (decision)

Pointer presses use the `gesture.ts` `trackPointer` function, with the track as the reference rectangle for its samples (OD-8). The rules, taken from the source:

- Only the primary button (`button === 0`) starts a session. For a mouse, `altKey`, `ctrlKey` and `metaKey` also prevent a press (source `useSlider` and `useSliderThumb`). Pen and touch do not check modifiers.
- A session is active at most once. While it is active, another press and any pointer that is not the session's pointer are ignored.
- A press on a thumb starts a **thumb session** for that thumb. The thumb's handler calls `stopPropagation()` so the track does not also start a press (source `useMove`). The thumb is focused, and the default is prevented.
- A press on the track or the fill starts a **track session**. The closest thumb is chosen (section 6.4), and if it is editable, a request to move it to the pressed position is made, then the session continues as a thumb session for that thumb. If the closest thumb is not editable, nothing happens: no focus change, no `preventDefault()`, no session (source parity: the source does not fall back to another thumb, SLIDER-003).
- A thumb session moves by delta. The position starts at the thumb's current fraction of the track, then adds the pointer's movement divided by the track length. Movement is negated for RTL and for vertical (source `useSliderThumb`). The position is stored as a **fraction**, not pixels, so a resize mid-drag does not jump (SD-4).
- A move proposes the snapped value for the position if it differs from the accepted value. It does not depend on whether the previous proposal was accepted, so a controlled refusal does not stop the drag (SLIDER-007).
- A release (`pointerup` with the session's pointer ID) ends the session and emits one `ui-change-end`. A cancel ends it with the last accepted value and reason `cancel` (OD-7).

### 6.4 Track press target (decision)

The source picks the thumb with a split on the sorted values, and the distance between candidates. For a press at value `v` (after `valueOfPercent` on the press position, with direction and orientation applied first):

1. `split` is the first index `i` with `v < values[i]`. If `split` is `-1`, the last thumb is closest. If `split` is `0`, the first thumb is closest.
2. Otherwise, let `left = values[split − 1]` and `right = values[split]`. Pick `split − 1` only when `|left − v| < |right − v|`. Ties pick `split` (the right, or later, thumb).

Equal values follow the same rules: with `[50, 50]`, a press below 50 takes thumb 0, and a press at or above 50 takes thumb 1 (SLIDER-003).

Pointer-down on the track also sets the value of the chosen thumb to the snapped press value before the drag starts. That is a request (reason `pointer`), so a track press refused by a controlled host leaves the thumb where it was, and the drag then moves it by delta from the unchanged position.

### 6.5 Label click (OD-10)

A click on the label part focuses the first enabled thumb, and it does so in every engine, because WebKit does not focus a range input from a label. The click listener is on the label part. It does not change the value. The label's `for` attribute is the form family's concern; the slider does not write it.

## 7. State machines

### 7.1 The slider interaction owner

One owner per attachment, named `slider/interaction`, built with `defineMachine` and `createOwner` (`src/internal/machine.ts`). It has three flat states: `idle`, `pointer` (one pointer session active) and `stopped` (after `destroy`). Dispositions are `accepted`, `ignored(reason)` or `rejected(reason)`. Guards are pure. DOM reads happen in the observe effects and come back as events.

**Context.** `mode` (`controlled` or `uncontrolled`, fixed), `scalar` (shape, fixed), `accepted` (number array in thumb order), `defaults` (baseline), `keys` (thumb keys in order), `disabledGroup`, `disabledThumbs` (per thumb, observed), `bounds` (step, global min and max, orientation), `direction` (`ltr` or `rtl`, from the computed style), `session` (null, or `{key, index, kind: 'thumb' | 'track', pointerId, pointerType, position, lastClientX, lastClientY, changed}`), `nativeKey` (the last `keydown` key on a thumb that was not taken over, or `null`), `pendingEnd` (`{index, key, reason}` or `null`), `restored` (internal: values carried over a disconnect).

**Events.** `OPTIONS` (complete snapshot), `REFRESH`, `POINTER_DOWN`, `POINTER_SAMPLE`, `POINTER_UP`, `POINTER_CANCEL`, `KEY` (takeover keys), `NATIVE_KEYDOWN`, `NATIVE_INPUT`, `NATIVE_CHANGE`, `REQUEST_RESULT` (`accepted` or refused, with the request's `index`, `value` and `reason`), `PROPOSE` (internal; from reset and commands), `RESET` (from the form reset task), `COMMAND`, `DISCONNECT`, `DESTROY`.

**Effects.** `propose` (dispatches `ui-value-request` or calls `onValueRequest`, then sends `REQUEST_RESULT`), `commit` (writes the accepted value to the DOM through the projection, dispatches `input`, `change` where the rules say, `ui-value-change` for uncontrolled commits), `end` (emits `ui-change-end` with the reason), `capture` (starts `trackPointer` for the target), `release` (ends the capture), `focus` (focuses a thumb), `preventDefault`, `observe` (reads the computed direction, the `disabled` attributes and the thumb keys, then sends `REFRESH` or `OPTIONS` as needed), `reset` (schedules the reset task through `scope.task`), `restoreAttrs` and `destroyScope` (on destroy).

**Invariants.**

1. A `propose` effect never runs while another one is awaiting `REQUEST_RESULT` in the same drain, because the queue serialises events.
2. `accepted` changes only in `commit`, and only in response to an accepted `REQUEST_RESULT` (uncontrolled) or an `OPTIONS` snapshot (controlled).
3. `ui-change-end` is emitted once per session end, once per takeover or native key (on `REQUEST_RESULT`, after the commit), and never by `DISCONNECT`.
4. No event after `stopped` changes the DOM or dispatches an event (`send` ignores events once the owner is stopped and counts them as late).

### 7.2 Transition table: interaction owner

| State | Event | Guard | Next state | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| init (`idle`) | owner created by `attachSlider` | structure valid; `value` shape valid; thumb keys unique | `idle` | `accepted` from `restored`, else `restrictValues(value or defaults)`; `defaults` from `defaultValue`, else each thumb's `value` attribute, else `minValue` | `observe` (direction, disabled, keys); DOM projection; `observeFormReset` registered before `attachField`; `input`/`change` not dispatched | accepted |
| `idle` | `OPTIONS` (complete) | shape and mode unchanged; thumb count unchanged; valid bounds | `idle` | `bounds`, `disabledGroup`, `defaults` replaced; controlled `accepted` = `restrictValues(value)`; uncontrolled `accepted` re-snapped to new bounds silently (SD-13) | Project; no `ui-value-request`, no `ui-value-change`, no `input` or `change` (convention: `update()` never notifies); if group disabled and a session exists it is cancelled (see `pointer`) | accepted |
| `idle` | `OPTIONS` with mode or shape change | value presence or shape differs | `idle` | none | none | rejected (`mode-fixed`), throws to caller, element restores last snapshot (D-038) |
| `idle` | `OPTIONS` with thumb count mismatch | `value` length differs | `idle` | none | none | rejected (`structure`), throws |
| `pointer` | `OPTIONS` with group disabled `true` | none | `idle` | `disabledGroup` true | `end` with reason `cancel`; `release`; no further request (OD-7, OD-11) | accepted |
| `pointer` | `OPTIONS` other | none | `pointer` | bounds or defaults replaced; session position kept | Project; no notification | accepted |
| any (not `stopped`) | `REFRESH` | none | same | `keys` and `disabledThumbs` re-read | Project attributes; no notification | accepted |
| `idle` | `POINTER_DOWN` on a thumb | enabled group; thumb enabled; primary button; no modifiers on mouse | `pointer` | session `{kind: 'thumb', key, pointerId, pointerType, position: thumbFraction, lastClientX}` | `focus`; `preventDefault`; `stopPropagation`; `capture` (gesture, on the thumb); `data-ui-dragging` on | accepted |
| `idle` | `POINTER_DOWN` on the track or fill | enabled group; closest thumb enabled; primary button; no modifiers on mouse | `pointer` | session `{kind: 'track', key: closest, ...}`; `pendingPress` = snapped press value | `focus` closest; `preventDefault`; `capture` (gesture, on the track); `propose` press value when it differs from `accepted[closest]` | accepted |
| `idle` | `POINTER_DOWN` on a disabled closest thumb or disabled group | none | `idle` | none | none (no focus change, no `preventDefault`) | ignored(`disabled`) |
| `idle` | `POINTER_DOWN` with a button other than primary, or a mouse with modifiers | none | `idle` | none | none | ignored(`button`) |
| `pointer` | `POINTER_DOWN` (any) | none | `pointer` | none | none | ignored(`session-active`) |
| `pointer` | `POINTER_SAMPLE` for the session's pointer | session exists | `pointer` | `position` += delta / track length (negated for RTL and vertical), clamped to `[0, 1]`; `lastClientX/Y` updated | `propose` the snapped value for the position when different from `accepted[index]` (reason from pointer type) | accepted |
| `pointer` | `POINTER_SAMPLE` for another pointer | none | `pointer` | none | none | ignored(`other-pointer`) |
| `pointer` | `POINTER_UP` for the session's pointer | pointer ID matches | `idle` | session cleared | `release`; `end` with reason from pointer type; `change` native if `changed` | accepted |
| `pointer` | `POINTER_CANCEL` (`pointercancel` or `lostpointercapture`) | pointer ID matches | `idle` | session cleared | `release`; `end` with reason `cancel`; `change` native if `changed` (OD-7) | accepted |
| `pointer` | `POINTER_UP` or `POINTER_CANCEL` for another pointer | none | `pointer` | none | none | ignored(`other-pointer`) |
| `idle` | `KEY` (takeover key, thumb enabled, group enabled) | key in the takeover set (section 6.2) | `idle` | `pendingEnd` = `{index, key, reason: 'keyboard'}`; if target differs, `PROPOSE` queued | `preventDefault` (keydown); `propose` target (if it differs); then `commit` on acceptance; `end` for the key | accepted |
| `pointer` | `KEY` (takeover key) | none | `pointer` | none | As `idle`, without changing the session (section 6.2) | accepted |
| `idle` | `KEY` for a native key (not in the takeover set) | none | `idle` | `nativeKey` = key | none (native step proceeds) | accepted |
| `idle` | `NATIVE_KEYDOWN` | none | `idle` | `nativeKey` = key | none | accepted |
| `idle` | `NATIVE_INPUT` (value read from the thumb) | value differs from `accepted[index]` after snapping | `idle` | none | `propose` with reason `keyboard` when `nativeKey` is set, else `native`; on refusal, `value` restored to `accepted` synchronously in the input listener (before `change`) | accepted |
| `idle` | `NATIVE_INPUT` with no change | snapped value equals accepted | `idle` | none | restore `value` property to accepted if it differs (silent) | accepted |
| `idle` | `NATIVE_CHANGE` | `pendingEnd` null | `idle` | `nativeKey` cleared | `end` with reason `keyboard` (or `native` when no keydown) for the thumb | accepted |
| `idle` | `REQUEST_RESULT` accepted, uncontrolled | result matches the outstanding request | `idle` | `accepted` = request value | `commit` (project; `input`; `change` if the value changed in this adjustment; `ui-value-change`) | accepted |
| `idle` or `pointer` | `REQUEST_RESULT` accepted, controlled | none | same | none (wait for `OPTIONS`) | none (no `ui-value-change`) | accepted |
| `idle` or `pointer` | `REQUEST_RESULT` refused | none | same | none | uncontrolled: restore the thumb's `value` to `accepted`; controlled: none; keyboard `pendingEnd` still emitted | accepted |
| `idle` | `RESET` (form reset task, attachment current) | `scope.alive` | `idle` | none | for each thumb where `defaults[i] !== accepted[i]`, in order, `PROPOSE` with reason `reset` (uncontrolled: commit each; controlled: request each); the value property is then synced to `accepted` even when refused (SLIDER-008) | accepted |
| `pointer` | `RESET` | none | `pointer` | none | ignored: the session takes precedence and the reset applies after the release, so the reset task is re-queued (`scope.task`) | ignored(`session-active`) |
| `idle` | `COMMAND` (`setThumbValue`, `setThumbPercent`, `incrementThumb`, `decrementThumb`) | thumb enabled | `idle` | none | `PROPOSE` with reason `command`; `incrementThumb` uses `max(stepSize, step)` on the global grid then neighbour bounds (source parity) | accepted or rejected(`disabled`) |
| `pointer` | `COMMAND` | none | `pointer` | none | ignored(`session-active`) | ignored |
| `idle` or `pointer` | `DISCONNECT` | none | `stopped` | none | `release` (no `ui-change-end`, no `ui-value-change`); keep accepted uncontrolled values for `preserve` (section 7.4) | accepted |
| any | `DESTROY` | none | `stopped` | session cleared | `release`; `restoreAttrs` (conditional); `destroyScope`; no events | accepted |
| `stopped` | any event | none | `stopped` | none | none; counted as late callback | ignored(`owner stopped`) |

### 7.3 Lifecycle table: element and attachment

| Element state (base) | Event | Action | Notes |
| --- | --- | --- | --- |
| `detached` | connect | `waiting`; observe subtree; probe parts | Base. Same as other families. |
| `waiting` | probe complete (track, thumbs, keys valid) | `attaching`: `attachSlider` | Invalid structure goes to `failed` with `reportError`. |
| `waiting` | probe incomplete (no thumb, or no track yet) | stay `waiting` | Base. |
| `attaching` | attached | `ready`: `data-ui-ready="true"`; `refresh` calls during attachment are replayed (D-054) | Base. |
| `attaching` | failed (`TypeError`, structure) | `failed`: `data-ui-ready="false"`, error reported | Base. Fixing the structure retries (D-025). |
| `ready` | mutation (keys, thumb count, parts) | structure changes → destroy and reattach; other child changes → `REFRESH` | Structure is the list in section 2.4. |
| `ready` | `.options` or scalar attribute | `OPTIONS` complete snapshot | Refused snapshot restores the last accepted one and throws (D-038). |
| `ready` | `disabled`, `aria-*` on thumbs, `name`, `form`, `dir`, `lang` change | `REFRESH` (`dir`/`lang` re-read direction and locale) | Controller-written attributes are not observed, so no feedback loop. |
| `ready` | disconnect | `DISCONNECT`, element `stopped`; `preserve` returns `restored` | Section 7.4. |
| any | destroy | `DESTROY` | Idempotent. Old handles ignored after `stopped`. |

Structure changes destroy the attachment, so a reattached instance starts with a fresh owner. A thumb that was removed is not reachable from the new owner. This is the stale-listener guarantee SLIDER-006 and SLIDER-013 check.

### 7.4 Reconnect and preserved values

On disconnect, the accepted **uncontrolled** values are preserved as `restored`. On reconnect the new attachment seeds its `accepted` from `restored` (validated against the thumb count, and restricted to the current bounds). The reset baseline is **not** replaced: it stays the declared default. This keeps "reset" meaning "return to what the host declared", and it keeps a disconnect from being a reset (SLIDER-013).

Controlled values are never preserved: the host supplies them again. Transient state (session, pending end, native key) is always reset on reconnect.

### 7.5 Destroy and resource release

`destroy` ends the owner, releases every pointer capture and listener (through the attachment's scope, so the resource ledger's `listeners` and `captures` return to baseline), cancels the pending reset task (`scope.task` is counted), and restores owned attributes and styles conditionally. It emits no event. A late `pointerup`, `pointercancel` or reset task after destroy does nothing.

## 8. Public projections

| Subject | Projection | Meaning | Source of truth | Native or semantic counterpart |
| --- | --- | --- | --- | --- |
| Root | `data-ui-ready` (`"true"` or `"false"`) | The controller is attached to complete markup and has reconciled once. | Base lifecycle (section 2.4) | none |
| Root | `data-ui-state` token `disabled` | The group is disabled. | Group `disabled` option | `disabled` on each thumb (OD-11) |
| Root | `data-ui-state` token `invalid` | The displayed validation fails. | Form field `validation()` | `aria-invalid` on the root (OD-12) |
| Root | `data-ui-state` token `dirty` and `touched` | Form field baseline and interaction (form contract A-5). | Form field | none |
| Root | `data-ui-state` token `empty` | Not used: a slider always has values. | none | none |
| Root | `data-ui-orientation` | `horizontal` or `vertical`. | Orientation option | `aria-orientation` on each thumb |
| Track, fill, output | `data-ui-orientation` | As root (OD-14). | Orientation option | none |
| Track, fill, output | `data-ui-state` token `disabled` | As root, applicable on each part (OD-14). | Group disabled | none |
| Thumb | `data-ui-dragging="true"` | This thumb has an active session (pointer). | Session in `slider/interaction` | `:active` is not used; the projection is explicit (OD-9) |
| Thumb | `:disabled` (native) | The thumb is disabled, by host or group. | Native `disabled` | native |
| Thumb | `:focus`, `:focus-visible`, `:hover` (native) | Focus and hover. | Browser | native pseudo-classes (K29) |
| Thumb | `aria-valuetext` | The formatted value of this thumb. | Accepted value and formatting | native (valuetext) |
| Output | text | The formatted value of the whole channel. | Accepted value and formatting | the `for` relationship |
| Activity and result | `data-ui-activity`, `data-ui-result` | Not written. The slider has no asynchronous operation, and a drag is not `working` (brief). | none | none |

Projections are written by `projectTokens`, `projectExtension` and `life.attr`, all from `src/internal/state.ts` and `src/internal/controller.ts`. The extension attributes used are `data-ui-orientation` and `data-ui-dragging`, both already in `STATE_EXTENSIONS`. The second needs the owner note changed (OD-9).

No compatibility aliases are needed: the slider has no preserved CSS class names, because the source classes (`react-aria-Slider` and others) are not part of this contract.

## 9. Style ownership

The controller writes only the functional geometry below, with longhand properties only (D-016). Each row is one selector and property pair, and the spec's `styleOwnership` list repeats the same pairs.

| Selector | Property | Value | Why |
| --- | --- | --- | --- |
| `[data-ui-part="track"]` | `position` | `relative` | The track is the containing block for thumbs and fill. |
| `[data-ui-part="track"]` | `touch-action` | `none` | Stops browser panning during a pointer drag. |
| `[data-ui-part="fill"]` (horizontal) | `position` | `absolute` | Places the fill over the track. |
| `[data-ui-part="fill"]` (horizontal) | `inset-inline-start` | `P%` where `P` is the start percentage | Logical start, so RTL follows direction. |
| `[data-ui-part="fill"]` (horizontal) | `width` | `S%` where `S` is the size percentage | The span between the first and last thumb (or the offset). |
| `[data-ui-part="fill"]` (horizontal) | `height` | `100%` | Fills the track height. |
| `[data-ui-part="fill"]` (vertical) | `position` | `absolute` | As horizontal. |
| `[data-ui-part="fill"]` (vertical) | `bottom` | `P%` | Start measured from the bottom. |
| `[data-ui-part="fill"]` (vertical) | `height` | `S%` | As horizontal, on the vertical axis. |
| `[data-ui-part="fill"]` (vertical) | `width` | `100%` | Fills the track width. |
| `[data-ui-part="thumb"]` (horizontal) | `position` | `absolute` | Places the thumb on the track. |
| `[data-ui-part="thumb"]` (horizontal) | `left` | `Q%` where `Q = p` (LTR) or `(1 − p) × 100` (RTL) | The thumb's position. |
| `[data-ui-part="thumb"]` (vertical) | `top` | `Q%` where `Q = (1 − p) × 100` | Vertical, top is the maximum. |
| `[data-ui-part="thumb"]` | `transform` | `translate(-50%, -50%)` | Centres the thumb on its position (source parity). |
| `[data-ui-part="thumb"]` | `touch-action` | `none` | As the track. |

The fill and thumb `left`, `top` and `inset-inline-start` values are the source's `thumbPosition` and `startPercent`/`endPercent` calculations, reproduced in `model.ts`.

Two points to note. The `transform` is centring geometry, not decoration, but it is the only property here that a theme might want to override; a theme that overrides it moves the thumb's hit area (test SLIDER-002 verifies the source positions). And no colour, font, border, radius, shadow or animation is written. `direction` is read, never written.

Harness allowlist (`styleOwnership`): one entry per row, with the selector and property list above. The horizontal and vertical fill and thumb rules share their selectors, so the allowlist lists both sets of properties on one selector.

## 10. Browser-test fixture notes

- The fixture is unstyled. Every child of the track except the thumbs and fill is in flow, so a track with only absolutely positioned children has zero height. Vertical pointer geometry therefore needs measurable track size. The fixture may contain an in-flow `<svg width="300" height="200" aria-hidden="true"></svg>` as the first child of the track, sized by its own attributes (OD-17). It is content, not style, and it is inside the track so it defines the reference rectangle.
- Thumb inputs get their `min`, `max` and `step` from the controller. Tests never write them.
- Pointer tests use `pointerPress` and `pointerPressAt` from `tests/browser/support/input.js` (decision D-047), which repeat a press only when the page receives no `pointerdown` on the target.
- Keyboard tests focus the thumb and use real key presses.
- FormData tests build `new FormData(form)` and assert the entries, not attributes.

## 11. Acceptance matrix

Every row is one independently observable browser case. The case title begins with the requirement ID, as conventions section 9 requires. Unless a row says otherwise, a case runs in Chromium, Firefox and WebKit, and the engine difference that matters is named in the row.

Source basis: `S` means a pinned source fact (file and symbol in section 1.1). `M` means a native measurement (section 6.1). `K` means a Keel rule or proposal, which is marked in section 13.

### 11.1 Requirements from the assignment (SLIDER-001 to SLIDER-015)

| Case title | Variant, state or transition | Setup and input | Observable result | Basis |
| --- | --- | --- | --- | --- |
| SLIDER-001 scalar value 50 reads a number and one thumb | scalar | `options.value = 50`, one thumb | `slider.value === 50`, one thumb, output `50` | S `useSliderState` |
| SLIDER-001 two thumbs `[20, 80]` read an array | array, two thumbs | `defaultValue: [20, 80]` | `value` is `[20, 80]`, two inputs with values 20 and 80 | S |
| SLIDER-001 three thumbs `[10, 50, 90]` read an array | array, three thumbs | three thumbs, `defaultValue` array | `value` equals the array | S |
| SLIDER-001 equal adjacent values `[50, 50]` keep both thumbs at 50 | equal adjacent | `defaultValue: [50, 50]` | both thumbs 50; ArrowRight on thumb 0 cannot pass thumb 1 | S `restrictValues` |
| SLIDER-001 both limits: a thumb at 0 and a thumb at 100 | limits | `defaultValue: [0, 100]` | values 0 and 100 accepted; Home and End on each stay at limits | S |
| SLIDER-001 no value option gives one entry per thumb at minimum | default | no `value`, `defaultValue` or thumb `value` attribute | `value` is `[0, 0]` for two thumbs | K (SD-11) |
| SLIDER-001 a thumb `value` attribute is the default when no option is given | attribute default | thumb `value="30"`, no `defaultValue` | `value` is `[30]` | K (OD-3) |
| SLIDER-001 scalar request emits a number and array request emits an array | shape | scalar and array attachments; one key press each | detail `value` is a number in the scalar case and an array in the other | S `createOnChange` |
| SLIDER-001 a mixed shape is a TypeError | shape | scalar `value` with array `defaultValue` | `TypeError` from `update`; element not ready | K |
| SLIDER-002 LTR horizontal: each native arrow steps by one and `aria-valuetext` agrees | horizontal LTR, native | focus thumb at 50; ArrowRight, ArrowLeft, ArrowUp, ArrowDown | values 51, 50, 51, 50 (the native and source mapping); `aria-valuetext` matches each value | M, S `useSliderThumb` |
| SLIDER-002 RTL horizontal: ArrowRight decreases and ArrowLeft increases in every engine | horizontal RTL | `dir="rtl"` on the root; thumb at 50; ArrowRight then ArrowLeft | 49 then 50 in all engines (WebKit through the takeover) | M, S `reverseX` |
| SLIDER-002 RTL ArrowUp and ArrowDown follow the vertical rule | horizontal RTL | ArrowUp, ArrowDown | 51, then 50 | M |
| SLIDER-002 vertical LTR: ArrowUp increases and ArrowDown decreases | vertical | `orientation="vertical"`, ArrowUp, ArrowDown | 51, 50 | S (mapping identical to horizontal) |
| SLIDER-002 vertical RTL: ArrowRight decreases | vertical, RTL | `orientation="vertical"` and `dir="rtl"` | ArrowRight decreases | S |
| SLIDER-002 pointer drag on a thumb moves right in LTR and left in RTL to increase | horizontal, both directions | press the thumb, move 80 pixels in the increasing direction | value increases in both directions | S `useSliderThumb` |
| SLIDER-002 vertical pointer drag up increases the value | vertical | sized fixture (OD-17); press thumb, move up | value increases | S |
| SLIDER-002 thumb geometry: LTR `left` is the percentage, RTL `left` is the inverse, vertical `top` is the inverse | geometry | `defaultValue: 25`, horizontal LTR, RTL, vertical | `style.left` `25%`, `75%`, and `style.top` `75%` | S `thumbPosition` |
| SLIDER-002 keyboard mapping is independent of orientation for the arrow keys | vertical | vertical LTR and horizontal LTR, same keys | the same value sequence | S |
| SLIDER-003 snapping to step 10 rounds a press to the nearest multiple | step 10 | track press at 34% of width | value 30 | S `valueOfPercent` |
| SLIDER-003 a nonzero minimum snaps on the grid from the minimum | min 5, step 10 | value 5, ArrowRight | value 15 | S `snapValueToStep` |
| SLIDER-003 fractional step 0.25 gives exact decimal values | step 0.25 | ArrowRight from 0.5 | value 0.75, FormData `0.75` | S `roundToStepPrecision` |
| SLIDER-003 a track press exactly between two thumbs picks the right thumb | two thumbs `[20, 60]` | track press at 40 | thumb 1 moves to 40 | S (tie rule) |
| SLIDER-003 equal values `[50, 50]` pick thumb 0 below and thumb 1 at or above | equal | track press at 40, then at 60 | thumb 0 at 40, then thumb 1 at 60 | S split rule |
| SLIDER-003 a press past all thumbs picks the last thumb | two thumbs | track press at 95 | last thumb | S |
| SLIDER-003 a track press whose closest thumb is disabled does nothing | disabled thumb | thumb 0 disabled; track press nearest thumb 0 | no value change, no focus change, no `ui-value-request` | S (no fallback) |
| SLIDER-003 PageUp uses the global page size with two thumbs | neighbour bounds | `[20, 80]`, minimum 0, maximum 100, step 1; PageUp on thumb 0 | thumb 0 becomes 30 (+10), not 26 | M (takeover), S `pageSize` |
| SLIDER-003 Home and End respect neighbour bounds | neighbour | `[20, 80]`; Home on thumb 0, then End on thumb 0 | Home gives 0; End gives 80, the value of thumb 1 | M, S |
| SLIDER-003 End on an off-grid maximum gives the largest aligned value | max 95, step 10 | End | value 90 | M |
| SLIDER-003 a disabled thumb cannot move with its keys or the pointer | disabled | thumb 0 disabled; ArrowRight; press and drag thumb 0 | no change | S `isThumbEditable` |
| SLIDER-003 snapping table for boundary values | boundary | table: values 6, 15, 94, 95, 97 for step 10 with `[0, 95]` | snapped values 10, 20, 90, 90, 90 | S (ported function) |
| SLIDER-004 ArrowRight at the neighbour maximum stays put and keeps focus | crossing | `[20, 40]` with step 1; thumb 0 at 39; ArrowRight twice | thumb 0 reaches 40 and then stays there (no crossing); focus stays; `name` unchanged | S `thumbBounds` |
| SLIDER-004 dragging thumb 0 past thumb 1 clamps at thumb 1 and keeps identity | crossing, pointer | drag thumb 0 to the right of thumb 1 | thumb 0 stops at thumb 1's value; the FormData names are unchanged and values sum to the clamped values | S `restrictValues` |
| SLIDER-004 a controlled value that would cross is normalised | crossing, controlled | host sets `[80, 20]` | value is `[20, 80]` (source normalisation, not sorted) | S `restrictValues` |
| SLIDER-005 each arrow press emits one request, one value change and one change end | keyboard, uncontrolled | ArrowRight three times | three `ui-value-request`, three `ui-value-change`, three `ui-change-end`, one `input` and one `change` per press | S `keyboardUpdate` and `onMoveEnd` |
| SLIDER-005 Home at the lower bound emits change end but no request | keyboard, boundary | thumb at 0; Home | one `ui-change-end`, no `ui-value-request` | S (change end always, request only when changed) |
| SLIDER-005 a drag emits many requests and one change end at release | pointer, uncontrolled | press, move in ten steps, release | many `ui-value-request`, one `ui-change-end` with the final value | S `onChangeEnd` |
| SLIDER-005 press without movement on a thumb emits one change end and no request | pointer, no movement | press and release | one `ui-change-end`, no request | S |
| SLIDER-005 pointercancel emits one change end with the last value and reason cancel | pointer cancel | press, move, dispatch `pointercancel` through the capture | one `ui-change-end` with reason `cancel` and the last accepted value; no further requests | S `useMove` cancel, K OD-7 |
| SLIDER-005 native key steps fire one input and one change per key | native | ArrowRight in LTR | exactly one `input` and one `change` (no duplicates from the controller) | M |
| SLIDER-005 `ui-value-change` is not emitted for controlled changes or `update()` | controlled, update | controlled attachment, host update | no `ui-value-change`; `update()` emits no request | K (convention) |
| SLIDER-006 resizing the track mid-drag keeps the thumb at its fraction | resize | press, resize the track wider, move | thumb keeps its fraction-based position; no jump to a stale pixel offset | K (SD-4) |
| SLIDER-006 losing pointer capture ends the session and later moves do nothing | lost capture | press, `releasePointerCapture`, move | `ui-change-end` with reason `cancel`; further moves emit nothing | S `lostpointercapture` (gesture) |
| SLIDER-006 disabling the control mid-drag cancels the session | disabled mid-drag | press, set `disabled`, move | one `ui-change-end` with reason `cancel`; no further request | K (OD-7) |
| SLIDER-006 disconnect mid-drag emits nothing and stale moves do nothing after reconnect | disconnect | press, remove element, dispatch moves, reconnect | no events while detached; no value change after reconnect | K (OD-7) |
| SLIDER-007 a refused drag request leaves the value; a later accepted one applies | controlled refusal | controlled; host refuses first request, accepts the next | value unchanged after refusal, then accepted value; no duplicate request for the same value | S, K |
| SLIDER-007 an external replacement during a drag is not overwritten by the stale accepted value | controlled, external update | host sets value during a drag; continue moving | the next request is computed from the pointer; the host's value is not re-sent | K (session position is not a value) |
| SLIDER-007 controlled acceptance emits no ui-value-change | controlled | host accepts | no `ui-value-change` | K |
| SLIDER-008 FormData carries one entry per named thumb with its value | form, two thumbs | `[20, 80]`, names `minimum` and `maximum` | `FormData` entries `minimum=20`, `maximum=80` | S, K |
| SLIDER-008 a fractional value submits its exact string | form, step 0.25 | value 0.75 | entry `0.75` | K |
| SLIDER-008 a disabled group submits nothing | form, group disabled | `disabled` on root | no entries | S `disabled` |
| SLIDER-008 a disabled single thumb is absent and the others remain | form, one thumb disabled | thumb 0 `disabled` | only thumb 1 entry | S |
| SLIDER-008 a thumb associated by `form` attribute from outside the form is submitted | form association | thumb `form="other"` outside the form | entry present in the form's `FormData` with the other form's element | native |
| SLIDER-008 native reset restores the baseline and the controller requests changed thumbs | reset, uncontrolled | values moved, then `form.reset()` | after the reset task, values equal the baseline; one request per changed thumb with reason `reset`; FormData matches | S `useFormReset` |
| SLIDER-008 controlled reset refused keeps the host value and resynchronises the input | reset, controlled | host refuses reset | thumb value equals the host value after reset | K |
| SLIDER-008 validate and invalid drive the root invalid state | validity | `invalid: true` and a failing `validate` | root `data-ui-state` contains `invalid` and `aria-invalid="true"` | K (OD-12) |
| SLIDER-008 server errors match names | server errors | `validationErrors` keyed by `minimum` | the error text is shown for the group | K (form contract 4.2) |
| SLIDER-008 dirty and touched follow edits and reset | projection | key press, then focus out, then reset | `dirty` and `touched` present, then absent after reset | K (form A-5) |
| SLIDER-009 the root is a group named by its label | relationship | label with ID, root `aria-labelledby` | `getByRole('group', {name})` matches the label text | S `groupProps` |
| SLIDER-009 a thumb's accessible name is the root label followed by its own label | relationship | `aria-label="Minimum price"` on thumb, labelled root | `getByRole('slider', {name: 'Price range Minimum price'})` | S `useSliderThumb` |
| SLIDER-009 output `for` lists the thumb IDs in order | relationship | two thumbs with IDs | `for` tokens equal the thumb IDs in tree order | S `outputProps` |
| SLIDER-009 output text equals the formatted value and is not a value owner | relationship | `[20, 80]`, write to output text | value unchanged; output text rewritten by the controller on the next change | S `getFormattedValue`, K |
| SLIDER-009 fill is derived: its geometry follows thumbs and is not a value owner | fill | single thumb with `fillOffset`; two thumbs | `inset-inline-start` and `width` match the thumbs | S `SliderFill` |
| SLIDER-009 host `aria-describedby` tokens survive and combine with the form description | relationship | host tokens plus a form description | host tokens first, description ID appended | K (D-068) |
| SLIDER-010 native markup initialises with names, labels and readiness and no stylesheet | init | innerHTML of the anatomy markup | `data-ui-ready="true"`, names, `aria-valuetext`, no authored style | K |
| SLIDER-010 properties assigned before upgrade are recovered | upgrade | reserved unregistered tag; `options` set before registration | first attachment uses the assigned options | K (base) |
| SLIDER-010 incomplete markup (no track) is not ready and completing it attaches | init, structure | markup without track, then add the track | `data-ui-ready="false"`, then `"true"` | K (base) |
| SLIDER-010 duplicate data-ui-key is invalid input | structure | two thumbs with the same key | `data-ui-ready="false"`, `consumeBrowserErrors` matches the duplicate error | K (OD-1) |
| SLIDER-010 a thumb with no key is invalid input | structure | thumb without `data-ui-key` | not ready; error reported | K (OD-1) |
| SLIDER-010 value length differing from thumb count is invalid structure | structure | `defaultValue` of three with two thumbs | not ready; error | K (OD-18) |
| SLIDER-011 a complete options snapshot replaces the previous one and omitted fields revert | update | `orientation` vertical, then `update({})` | orientation horizontal, step 1, `aria-orientation` reverted | S, K |
| SLIDER-011 replacing a child thumb reattaches and the old thumb stops responding | refresh | remove thumb 0 and add a thumb with a new key | the old input's key presses have no effect; new thumb works | K (structure rule) |
| SLIDER-011 a nested composite's thumbs are excluded from the parent's parts | nested | a `ui-slider` inside a `ui-*` boundary inside another | parent queries do not return nested thumbs | K (boundary rule) |
| SLIDER-011 one user action produces one request | single | one key press | one `ui-value-request` | K |
| SLIDER-012 controlled channel: reject one request, accept another, then replace externally | controlled | refuse the first, accept the second, host replaces | committed value, DOM value and FormData agree at each step | S, K |
| SLIDER-012 an options update emits no user request | controlled, update | host sets the value | no `ui-value-request` | K |
| SLIDER-013 disconnect during a pointer session then reconnect the same element | lifecycle | press, remove, reconnect, move | no old session; no stale events | K |
| SLIDER-013 reconnect preserves uncontrolled values and keeps the declared baseline | lifecycle | move, remove, reconnect, then reset | value preserved; reset returns to the declared default | K (section 7.4) |
| SLIDER-013 a late form reset task after replacement does nothing | lifecycle, reset | form reset, then replace the fixture before the task runs | no request on the new instance | K |
| SLIDER-014 two sliders on one page keep their values, IDs and events independent | composition | two sliders with names and IDs | events carry their own `value`; one slider's key presses do not change the other | K |
| SLIDER-014 destroy restores only attributes still owned | ownership | destroy after host sets `aria-describedby` | host attribute survives; controller's `aria-labelledby` token removed | K (conventions 5) |
| SLIDER-015 the case sequence runs twice with the same results and returns to baseline | repeat | the sequence A, B, A on one page | diagnostics return to the recorded baseline after each case | K (browser contract) |

### 11.2 Newly resolved requirements (SLIDER-101 onward)

| Case title | Variant, state or transition | Setup and input | Observable result | Basis |
| --- | --- | --- | --- | --- |
| SLIDER-101 `null`, `NaN` and non-number values are TypeError | invalid options | `value: null`, `NaN`, `'5'` | `TypeError` at attachment or update; no change | K (4.1) |
| SLIDER-101 `minValue > maxValue`, or step zero or negative is TypeError | invalid options | options | `TypeError` | K |
| SLIDER-102 switching controlled and uncontrolled through `update()` is refused | mode | attach controlled, then `update({})` | `update` throws `mode-fixed`; the previous snapshot is restored (D-038) | K (conventions 4) |
| SLIDER-103 a press on a thumb does not start a native drag, and the value follows only the controller | native drag | press on the thumb, move | the value follows the controller's delta; only one `input` source (the controller's) | M (probe 3) |
| SLIDER-104 pressing a thumb off its centre keeps the grab offset | pointer, grab | press 10 pixels right of the thumb's centre, move 20 | value changes by the movement, not a jump to the pointer | S (delta) |
| SLIDER-105 a press focuses the pressed or closest thumb | focus | press a thumb; press the track | focus on the thumb input in both cases | S `focusInput` |
| SLIDER-105 `autofocus` on a thumb focuses it natively and the controller does not steal focus | focus | thumb with `autofocus` | that thumb focused, no other | native |
| SLIDER-106 only a primary button starts a session; modified mouse presses are ignored | pointer, modifiers | right button; Ctrl+press | no session, no request | S (`button`, modifiers) |
| SLIDER-106 a second pointer during a session is ignored | pointer, multi | press with two pointers | one session only | S (`session-active`) |
| SLIDER-107 Shift+Arrow and PageUp and PageDown use the global page size | takeover | Shift+ArrowRight; PageDown; on a single thumb 0 to 100 | +10 and −10 | M, S |
| SLIDER-108 RTL Left and Right are taken over and match the source in every engine | takeover, RTL | RTL thumb at 50; ArrowRight | 49 in all engines | M (WebKit) |
| SLIDER-109 a takeover key steps once: the native step is prevented | takeover | Shift+ArrowRight | one value change, exactly one `input` and one `change` | M (probe 2) |
| SLIDER-110 native arrows, Home and End produce one request each | native | ArrowRight, Home | one request per key; native events in order `keydown`, `input`, `change` | M |
| SLIDER-111 a refused native key step restores the accepted value before `change` | native, refused | uncontrolled listener cancels the request | the value after `change` equals the accepted value | K (radio group 5.4 pattern) |
| SLIDER-112 a label click focuses the first enabled thumb | label | click the label | first enabled thumb focused in all engines (WebKit does not do this natively) | M (WebKit), S `labelProps.onClick` |
| SLIDER-113 formatOptions and locale affect the output and aria-valuetext | format | `formatOptions: {style: 'percent'}`, `locale: 'de-DE'` | output text and valuetext use the format | S `numberFormatter`, K |
| SLIDER-114 two values use the range format and three use a list | format | `[20, 80]`, `[10, 50, 90]` | output range text for two values, list text for three | S `getFormattedValue` |
| SLIDER-115 vertical geometry: top positions and the fill from the bottom | vertical geometry | sized fixture; vertical with `[25, 75]` | thumb `top` and fill `bottom` match the percentages | S (OD-17: evidence gap if the fixture is rejected) |
| SLIDER-116 the fill spans first to last thumb and starts at the offset for one thumb | fill | one thumb with `fillOffset: 40`; two thumbs | fill start and size | S `SliderFill` |
| SLIDER-117 a host reordering of thumbs reattaches and keeps key identity | structure | swap two thumb elements in the DOM | structure change; keys still map to their own inputs | K (section 2.3) |
| SLIDER-118 thumbs cannot cross when markup order contradicts the values | structure, order | thumbs in markup with values `[80, 20]` | normalised by `restrictValues`; index follows tree order | S |
| SLIDER-119 the thumb `value` attribute is the default only at first attachment | default | thumb attribute `30`; later host change to `70` | default stays 30; controller's own writes are not re-read | K (OD-3, section 5.2) |
| SLIDER-120 a track press reaches the closest enabled thumb only | track | disabled closest thumb | no change (see SLIDER-003) | S |
| SLIDER-121 a press on the fill starts a track press, a press on a thumb does not | track | press on the fill; press on a thumb | track press on fill; thumb press on thumb only | S `stopPropagation` |
| SLIDER-122 a press on a thumb whose track press would choose another thumb takes the thumb | thumb press | press thumb 1 when the track rule would pick thumb 0 | thumb 1 moves | S |
| SLIDER-123 a host refusal of a track press leaves the thumb, then the drag moves from there | controlled, track press | refuse the press value request, then drag | thumb unchanged after refusal, moves by delta after | K |
| SLIDER-124 a group disabled before a press ignores all presses, focus and label clicks | disabled | `disabled` group | no focus, no request, label click does nothing | S |
| SLIDER-125 a host-disabled thumb stays disabled when the group is enabled | disabled, ownership | thumb `disabled`; group enabled and disabled and enabled again | the host thumb stays disabled; the controller's disabled write is removed | K (OD-11) |
| SLIDER-126 destroy keeps a host-authored disabled attribute | ownership | host disabled thumb; destroy during group disabled | the host attribute remains | K (OD-11) |
| SLIDER-127 destroy removes generated IDs and restores attributes | ownership | thumbs without IDs | generated `id` removed; conditional restores | K (generated IDs) |
| SLIDER-128 destroy during a session releases capture and listeners | resource | press, destroy, check the ledger | `captures` and `listeners` return to baseline | K (section 7.5) |
| SLIDER-129 late pointer events after destroy change nothing | resource | destroy, then dispatch `pointermove` and `pointerup` on window | no request, no event | K |
| SLIDER-130 a late reset task after destroy does nothing | resource | form reset, destroy before the task | no request | K |
| SLIDER-131 refresh re-reads the computed direction after `dir` changes | direction | change `dir` on root, then `refresh()` | keyboard mapping changes to the new direction | K (OD-15) |
| SLIDER-132 aria-valuetext and aria-orientation are set on every thumb | ARIA | two thumbs | each thumb has its own valuetext and orientation | S |
| SLIDER-133 the ledger returns to baseline after each case | resource | any case | `machines`, `attachments`, `listeners`, `observers`, `timers`, `frames`, `captures` return to baseline | K (browser contract) |
| SLIDER-134 vertical RTL applies the horizontal direction rule to arrows only | vertical RTL | ArrowRight in vertical RTL | decreases | S |
| SLIDER-135 keys during a pointer session are handled without ending it | session | press, ArrowRight, move, release | the key step applies; the drag continues; one change end at release | S (keyboard branch) |
| SLIDER-136 touch pointer type gives reason touch | touch | Chromium with touch emulation (evidence gap in WebKit and Firefox) | reason `touch` on the request | K (OD-22) |
| SLIDER-137 pointer drag fires one input per change and one change at release, only when changed | native events | drag with changes; press without change | `input` per accepted change; one `change` at end when changed; none when not | K (OD-5) |
| SLIDER-138 fillOffset is clamped to the bounds | fill | `fillOffset: 200` | clamped to maximum | S `clamp` |
| SLIDER-139 a bounds change re-snaps uncontrolled values silently | bounds | change `maxValue` below the value | value snapped, no request, no `ui-value-change` | K (SD-13) |
| SLIDER-140 the output text is re-rendered after a value change and not from the host's children | output | host children in output | children replaced by the formatted text | K (OD-21) |

Each row is one case, and several rows can share a requirement ID. I have not added the rows up into a total. Every row is run in three engines unless it is named as an evidence gap in section 11.3.

### 11.3 Evidence gaps and projects

- SLIDER-115 (vertical geometry) and the vertical rows of SLIDER-002 depend on OD-17. If the in-flow sized fixture is rejected, they become evidence gaps, not passing rows.
- SLIDER-136 (touch) is recorded in Chromium only, with emulated touch. Firefox and WebKit have no equivalent touch emulation in this harness. It is an evidence gap in those engines.
- Physical devices, screen readers and voice control are outside this matrix. The browser tests establish DOM and ARIA relationships, and native key and pointer behaviour, not assistive technology output.

## 12. Assignment boundary

- Allowed paths: `packages/design-system/src/behaviours/slider/`, `packages/design-system/src/elements/slider.ts`, `packages/design-system/tests/browser/slider.spec.js`, `packages/design-system/docs/components/slider.md`, this contract, and `packages/design-system/docs/implementation/reports/slider.json`.
- Forbidden shared paths: `package.json`, `package-lock.json`, `packages/design-system/package.json`, `packages/design-system/src/internal/`, `packages/design-system/src/elements/base.ts`, `packages/design-system/tests/browser/support/`, `vite.browser.config.ts`, `playwright.config.js`, `biome.json`, `src/index.ts`, and other files under `docs/implementation/`.
- Shared services used, read only: `src/internal/controller.ts`, `machine.ts`, `scope.ts`, `gesture.ts`, `state.ts`, `events.ts`, `locale.ts`, `field.ts`, `resources.ts`. The form family's `src/behaviours/form/` is used through `attachField` and `observeFormValidation` only.
- Test file: `tests/browser/slider.spec.js`, using `componentFile` and `expectReleased`. Entry `/build/elements/slider.js`, tags `['ui-slider']`.
- Port: `43240`. Output directory: `test-results/slider`.
- Commands (from conventions section 10):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43240 KEEL_TEST_OUTPUT=test-results/slider npx playwright test -c playwright.config.js tests/browser/slider.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43240 KEEL_TEST_OUTPUT=test-results/slider npx playwright test -c playwright.config.js tests/browser/slider.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/slider src/elements/slider.ts tests/browser/slider.spec.js
```

- Browser projects: `chromium`, `firefox`, `webkit`, run sequentially (decision D-048).
- Required outputs: this contract (frozen form), `docs/components/slider.md` (consumer documentation), and the worker report at `reports/slider.json`.
- Shared dependency changes requested (for the orchestrator): register `ui-change-end` (OD-4); extend the owner text of `data-ui-dragging` (OD-9); add the package `exports` entries (`./behaviours/slider`, `./elements/slider`) at integration.
- Blocked dependencies: none that prevent Phase B, provided the orchestrator decides OD-1, OD-4, OD-6 and OD-17.

## 13. Source differences and proposals

Classification: **Source** means the pinned source does this. **Native** means the browser does it and Keel relies on it. **Keel rule** means an existing repository decision. **Deviation** and **Proposal** are not approved until the orchestrator says so.

| ID | Source behaviour | Keel behaviour | Classification | Cases | Authority |
| --- | --- | --- | --- | --- | --- |
| SD-1 | `useMove` takes every arrow key over (preventDefault and stopPropagation) and fires `onChangeEnd` per arrow. | Plain arrows in LTR and vertical stay native. Measured equal in all engines. Change end comes from the native `change` event. | Native equivalent (measured) | SLIDER-002, SLIDER-005 | Proposal |
| SD-2 | Shift+Arrow and PageUp and PageDown use the source page size. | Takeover of these keys in every engine. | Deviation from native (required for parity) | SLIDER-003, SLIDER-107 | Proposal (OD-6) |
| SD-3 | RTL Left and Right reverse in the source. | Takeover in every engine (native WebKit does not reverse). | Deviation from native (measured) | SLIDER-002, SLIDER-108 | Proposal (OD-6) |
| SD-4 | The source's drag position is pixels from the old size, so a resize jumps. | The session stores a fraction, so a resize keeps the thumb at its fraction. | Deviation (defect correction) | SLIDER-006 | Proposal |
| SD-5 | `pointercancel` ends a drag like pointer up. Lost capture is not handled. | Pointer cancel and lost capture end with reason `cancel`, last accepted value. Disabling mid-drag cancels too. | Deviation (extension of source) | SLIDER-005, SLIDER-006 | Proposal (OD-7) |
| SD-6 | Mouse, pointer and touch handlers. | Pointer events only, with `touch-action: none`. | Deviation (OD-22) | SLIDER-136 | Proposal |
| SD-7 | Direction comes from the locale provider. | Direction comes from the computed style of the root (`dir` or CSS), read at events and refresh. | Deviation (OD-15) | SLIDER-002, SLIDER-131 | Proposal |
| SD-8 | The thumb is a positioned `div` with a visually hidden input. | The native input is the thumb part, positioned. | Deviation (OD-2) | SLIDER-002, SLIDER-009 | Proposal |
| SD-9 | The label's `htmlFor` is removed and a click focuses thumb 0. | Same effect through a click listener on the label part. | Source (behaviour kept) | SLIDER-112 | Proposal (OD-10) |
| SD-10 | `aria-invalid` on each input. | `aria-invalid` on the root surface, through form R2-1. | Deviation (form contract) | SLIDER-008 | Proposal (OD-12) |
| SD-11 | Without `defaultValue` the value is `[minValue]`, one thumb. | Without an option, each thumb takes its `value` attribute, else `minValue`. | Deviation | SLIDER-001 | Proposal (OD-3) |
| SD-12 | The thumb `index` is a prop defaulting to 0. | Identity is `data-ui-key`; index is the tree position. | Deviation (OD-1) | SLIDER-010, SLIDER-117 | Proposal |
| SD-13 | Uncontrolled values are not re-snapped on a bounds change. | Silent re-snap on `OPTIONS`. | Deviation (correction) | SLIDER-139 | Proposal |
| SD-14 | Output `children` (render prop) can replace the text. | Output text is owned. | Deviation (OD-21) | SLIDER-140 | Proposal |
| SD-15 | Output has `aria-live="off"`. | Same. | Source | SLIDER-009 | Source |
| SD-16 | Change notifications are `onChange` (continuous) and `onChangeEnd` (terminal). | `ui-value-request` per proposal, `ui-value-change` after an accepted uncontrolled change, and a new `ui-change-end`. Controlled acceptance emits no change notice. | Deviation (naming and convention) | SLIDER-005, SLIDER-007 | Proposal (OD-4) |
| SD-17 | Pointer presses use `useMove` and `useSlider`. | The gesture service and no press service (activation does not apply). | Deviation (OD-8) | SLIDER-005 | Proposal |
| SD-18 | `NumberField` bound to thumbs by slot. | Not implemented. Host composition through `setThumbValue`. | Framework-only or host composition (OD-16) | none | Proposal |
| SD-19 | Form reset runs `setThumbValue` for each thumb through `useFormReset`. | Native reset plus a reconcile task that requests each changed thumb. | Native equivalent | SLIDER-008 | Proposal |
| SD-20 | Hover and focus are exposed as render state and data attributes. | `:hover` and `:focus-visible` pseudo-classes (K29). | Keel rule | SLIDER-002 | Keel rule |
| SD-21 | Formatting through `Intl.NumberFormat` (`useNumberFormatter`). | `NumberFormatter` from `@internationalized/number`, with `formatRange`, and `Intl.ListFormat` for three or more. | Deviation (library, same outputs to be proved) | SLIDER-113, SLIDER-114 | Proposal |
| SD-22 | Render-prop state object. | Readouts and commands on the handle (section 3.4). | Framework-only (object shape) | SLIDER-001 | Proposal |
| SD-23 | `isInvalid`, `isRequired` and `validationState` on thumbs (deprecated). | Form field settings. `required` not supported (no range constraint). | Deviation (deprecated source props) | SLIDER-008 | Proposal |
| SD-24 | The slider's `dragging` is a render prop and a data attribute on the thumb. | `data-ui-dragging`, reusing the registry name (OD-9). | Deviation (registry owner) | SLIDER-005 | Proposal (OD-9) |

Breaking changes to existing Keel code: none. The slider has no legacy implementation in `src/`. `ui-slider` is a new tag. The only shared change is the new registered `ui-change-end` name, and extending the `data-ui-dragging` owner text in the registry, both requested from the orchestrator.

## 14. Approval

| Item | State |
| --- | --- |
| Contract revision | 1 (draft) |
| Worker | `slider-1`, drafted, not reviewed |
| Orchestrator decisions | OD-1 to OD-22 pending |
| Frozen hash | `sha256: null` (assignment `contract.state: "drafting"`) |
| Phase B | Not started. No implementation or test code exists yet. Nothing committed. |

Section 0 is the list to answer. Once the orchestrator answers and freezes, the worker can implement. Phase B needs OD-1, OD-4, OD-6 and OD-17 decided; the rest can be taken on the recommended defaults.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit f2edb6d. These amendments override anything above that conflicts with them.

- **A-1 (OD-4).** The adjustment-end event is registered as **`ui-value-commit`** (non-cancelable; D-069), not `ui-change-end`. Detail `{value, index, key, reason}`; once per completed adjustment, as proposed. Every other OD-4 rule stands.
- **A-2 (OD-6).** Accepted. Taking over Left and Right in RTL in every engine, not only WebKit, is required because the controller must not detect the engine; one code path keeps behaviour identical everywhere. Shift+Arrow and the Page keys are taken over in every engine because every engine differs. Plain arrows, Home and End stay native.
- **A-3 (OD-5).** Accepted. Script-made changes dispatch `input` per accepted change and one `change` at the end of an adjustment, only when the value changed; they are untrusted events, which the consumer doc states.
- **A-4 (OD-7).** The source ends a drag on `pointercancel` with the current value and calls `onChangeEnd`: follow it exactly (cite the `useMove` lines). Lost capture and the group becoming disabled mid-drag end the session the same way, since the source has no rule for them; record that as a difference. Disconnect emits nothing.
- **A-5 (OD-8).** Accepted: `gesture.ts` `trackPointer`, not the press service; the slider has no activation.
- **A-6 (OD-17).** Accepted, and needs no exception: the browser-test rules allow native `width` and `height` attributes that give meaningful intrinsic geometry. An in-flow `<svg width height>` in the track gives vertical tests a measurable track.
- **A-7.** OD-1 to OD-3 and OD-9 to OD-22 are approved as recommended. OD-9's owner note on `data-ui-dragging` is committed (D-069).
- **A-8 (source questions).** The `pointercancel` handling and the form-reset ordering listed in section 0 are answerable from the pinned source: read `useMove.ts`, `useSliderState.ts` and `useFormReset` and follow them; cite the lines in the report. They are not orchestrator decisions.
- **A-9.** All SD items are recorded compatibility differences, not user-approved deviations. Total the matrix rows (11.1 and 11.2) and state the number in the report; every row gets a case whose title starts with its requirement ID. `for` and other ARIA reference lists use `life.tokens` (D-068). Use `pointerPress`/`pointerPressAt` (D-047); run engines one at a time with one worker (D-048) on port 43240.
- **A-10.** Before implementing: delete your untracked draft, merge `components/implementation` into `comp/slider`, and confirm the frozen hash.

## Orchestrator correction (revision 2)

Recorded at integration of `9a4e1f4`.

- **A-R2-1 (names).** Where the text above says `ui-change-end`, `onChangeEnd` or `formattedValue(key)`, read `ui-value-commit` (D-069), `onValueCommit` and `formattedThumb(key)`.
- **A-R2-2 (source lines).** `useMove.ts` 205 to 213 (listener at 227) ends a drag on `pointercancel`, and `useSliderState.ts` 326 to 327 fires `onChangeEnd`; lost capture and disabling mid-drag end the session the same way, recorded as a difference. `useFormReset.ts` 22 to 26 resets synchronously inside the `reset` event; Keel reconciles a task later (D-023), recorded as a difference.
- **A-R2-3 (takeovers, every engine).** Shift+Arrow, PageUp, PageDown, and Left and Right in RTL. Plain arrows, Home and End stay native.
- **A-R2-4 (C-106).** A thumb `pointerdown` always prevents the native range drag, including presses the controller ignores; otherwise a visible native input would move on its own.
- **A-R2-5 (C-117).** After a reorder that contradicts ascending values, values are normalised by `restrictValues` as the source does (SLIDER-117, SLIDER-118).
- **A-R2-6 (engine fact).** Firefox fires no `change` when a refused key step restores the last committed value; SLIDER-111 asserts that any `change` carries the accepted value and records the difference.
