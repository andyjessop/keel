# ColorSwatch implementation contract

**Status: DRAFT revision 0, written by the `color-swatch` worker for orchestrator review. It is not frozen.** Nothing here is approved until the orchestrator resolves the contract issues in section 0 and sets `contract-ready`. Every place where this draft chooses something the brief, the shared rules or the conventions do not already settle is labelled **PROPOSAL**, **SOURCE DIFFERENCE (SD-n)** or **ISSUE (CI-n)**.

This contract covers two things that ship together: the `ColorSwatch` family, and the shared colour value model in `src/internal/color.ts` that every other colour family imports (conventions section 1, decision D-008). The colour model is large enough that it has its own section (4) and its own requirement block (`COLOR-SWATCH-101` to `COLOR-SWATCH-115`).

## 0. Decisions needed from the orchestrator

Each item says what I would do if the orchestrator simply says "go with the recommendation". Detail is in the section named in brackets.

| ID | Question | Recommendation | Section |
| --- | --- | --- | --- |
| CI-1 | **How does the swatch expose its colour to the host without writing decorative styles?** | Approve two channels. (a) An optional SVG paint part, `data-ui-part="paint"`, whose presentation attribute `fill` the controller keeps equal to the accepted colour (an attribute, no `style`). The brief already sanctions this. (b) One inert inline custom property, `--ui-color-swatch-color`, on the swatch root, so host CSS can paint any box with `background: var(--ui-color-swatch-color)`. (b) is the only inline style the swatch writes and needs an entry in the harness `styleOwnership` allowlist. If you approve only one, approve (b), because (a) forces SVG markup. If you approve neither, the swatch is semantics-only and hosts paint from the read-only `cssColor` property. The rows that depend on a channel are then dropped: all of 111 and the custom-property check in 007 if (b) is refused; all of 112, and the paint rows in 007 and 008, if (a) is refused. | 2.4, 9 |
| CI-2 | **Which locales ship for colour names?** The source ships 34 locales through `@internationalized/string`, which Keel does not depend on and which `src/internal/` does not provide. | Ship en-US only inside `color.ts`, plus a documented `registerColorStrings(locale, strings)` hook, and have the orchestrator decide whether to port the other 33 dictionaries as a separate orchestrator-owned data module (I cannot add files under `src/internal/` apart from `color.ts`). Numbers and percentages are already fully localised through `@internationalized/number`; only the words are English until then. This is a real parity gap against the source and is listed as SD-10. | 4.9 |
| CI-3 | **How do the browser tests and the other colour families reach the colour model?** `vite.browser.config.ts` only builds element and behaviour entries and `testing/*`. | Re-export the model from `src/behaviours/color-swatch/index.ts` (`export * from '../../internal/color'`). The spec then imports it from `/build/behaviours/color-swatch.js`. Dependants keep importing `../../internal/color` inside the repository. The alternative is for you to add `export * from '../internal/color'` to `src/testing/internals.ts`; I can do the work either way but I cannot edit that file. | 4.1, 11 |
| CI-4 | **Two-way attributes.** `aria-label` and `aria-labelledby` are both host input (the source composes them) and controller output. Conventions section 6 says not to observe attributes the controller itself writes. | Approve a narrow exception for these two attributes. The base element already discards the controller's own synchronous mutation records, so there is no feedback loop. The controller treats a value that differs from its last write as a new host value and writes the latest host value back on destroy. | 6.3 |
| CI-5 | **`UiElement` stays unready after a failed attach even when the host later supplies valid `.options` or a valid attribute.** In state `failed`, `OPTIONS` and `ATTRIBUTE` are accepted without an effect; only a subtree mutation retries. | Ask for a base change: in `failed`, `OPTIONS` and `ATTRIBUTE` should enqueue a `probe` effect. Without it, an invalid `color` that is later corrected through `.options` stays unready. My element works around the attribute case by observing the `color` attribute, so only the `.options` recovery case is affected (it is listed as a known limitation, not a test). | 7.2 |
| CI-6 | **Source differences SD-1 to SD-14** (section 12). Most tighten the colour parser so unsupported strings cannot produce an invented colour, which `COLOR-SWATCH-005` requires. | Approve SD-1 to SD-9 and SD-11 to SD-14. SD-10 is CI-2. | 12 |
| CI-7 | **Element and "decorative use".** The brief says a custom element is optional, and the assignment lists the tag `ui-color-swatch`. The brief's "decorative use" row has no source prop. | Ship level 1 native markup (documented, no code), the element `ui-color-swatch`, and `attachColorSwatch`. A decorative duplicate is the host putting native `aria-hidden="true"` on the swatch; there is no `decorative` option. | 2, 3 |
| CI-8 | **Module-level mutable state.** `registerColorStrings` keeps a registry in module scope. The shared rules discourage application-wide mutable singletons. | Accept it: it is explicit, returns a disposer, holds no resources and mirrors the source's global dictionary hook. | 4.9 |
| CI-9 | **Public helper names** that the other colour families will consume (`getAccessibleColorName`, `colorIdentity`, `colorsEqual`, `normalizeColor`, `tryParseColor`, `ColorError` and the guards). | Approve the list in 4.1 as the frozen import surface. Dependants must not fork it. | 4.1 |
| CI-10 | **No registry additions are needed.** The swatch dispatches no events, projects no `data-ui-state` token, no `data-ui-activity`, no `data-ui-result` and no extension attribute. | Confirm. | 8 |
| CI-11 | **Colour-model cases live in `color-swatch.spec.js`.** They are numbered `COLOR-SWATCH-101` and up and run in all three engines. Dependants rely on them rather than re-testing the model. | Confirm. | 10 |

I also verified the inputs this draft was written against. The worktree HEAD is `e4d13af1991615ae6609ac578dd7b6b62fceccff`. The SHA-256 values for `conventions.md`, `shared-rules.md`, `browser-tests.md` and the brief match the assignment JSON.

## 1. Identity and authority

- **Family ID:** `color-swatch`. **Public name:** ColorSwatch. **Owned parts:** `ColorSwatch`. **Tag:** `ui-color-swatch`. **Test port:** 43210.
- **Shared capability owned:** `packages/design-system/src/internal/color.ts`, the colour value model (conventions section 1). Consumers: `color-area`, `color-slider`, `color-wheel`, `color-field`, `color-swatch-picker`, `color-picker`.
- **Contract revision:** 0 (draft). **Contract hash:** not set (assignment `contract.sha256` is `null`, state `drafting`).
- **Shared rules hash:** `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851`. **Conventions hash:** `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010`. **Browser contract hash:** `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149`. **Brief hash:** `200ed695b81fac08207c1a29935ecd9c83342a879bf1918c97e643265895be5b`.
- **Target base commit:** `e4d13af1991615ae6609ac578dd7b6b62fceccff`. **Pinned Adobe source commit:** `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`.
- **Source symbols:** `ColorSwatch`, `ColorSwatchProps`, `ColorSwatchRenderProps` (`react-aria-components/src/ColorSwatch.tsx`), `useColorSwatch` and `AriaColorSwatchProps` (`react-aria/src/color/useColorSwatch.ts`), and the colour model in `react-stately/src/color/Color.ts` and `types.ts` (`Color`, `ColorAxes`, `ColorChannel`, `ColorChannelRange`, `ColorFormat`, `ColorSpace`, `parseColor`, `getColorChannels`). The slice `slices/color-swatch.json` also pulls in `ClassNameOrFunction`, `ContextValue`, `DOMRenderFunction`, `DOMRenderProps`, `SlotProps`, `StyleOrFunction`, `StyleRenderProps` and `ColorSwatchContext`; all are React rendering plumbing and are dispositioned in 3.1. Source links: `https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/` followed by `packages/react-aria-components/src/ColorSwatch.tsx`, `packages/react-aria/src/color/useColorSwatch.ts`, `packages/react-stately/src/color/Color.ts`, `packages/react-stately/src/color/types.ts`, `packages/react-stately/intl/color/en-US.json` and `packages/react-aria/intl/color/en-US.json`. Audit sections: "Colour controls", "Colour values and shared parts", "ColorSwatch" (claims C27, C28, C33).
- **Dependencies:** shared foundation only (`controller.ts`, `machine.ts`, `scope.ts`, `locale.ts`, `elements/base.ts`). No integrated dependency commit applies. Shared services used: K19 `locale.ts` (`localeOf`, `numberFormatter`) and K29 `state.ts` (only to confirm that nothing is projected; see section 8).
- **Implementation level:** level 1 (native markup) for static use, which needs no JavaScript and is documented, not implemented. Level 3 (native enhancement) for `ui-color-swatch` and `attachColorSwatch`, which keep the native `role="img"` semantics and add a bounded controller. The colour model is a pure module and sits outside the levels.

I read the exact source for `Color.ts`, `useColorSwatch.ts` and `ColorSwatch.tsx` at the pinned commit rather than relying on the catalogue declarations alone. I did not execute that source (it is third-party code). Every number I quote from it in this contract is either read directly from the text or worked out by hand, and I say which.

## 2. Public anatomy

### 2.1 What a swatch is

A swatch shows a colour and gives it an accessible name. It has no value the user can change, no selection, no activation and no form value. In the source, `useColorSwatch` returns `role="img"`, an `aria-roledescription` of "color swatch", an `aria-label` made from the colour's name, and a `backgroundColor` style. This contract keeps every semantic part of that and replaces the style with the channels in 2.4.

### 2.2 Three ways to use it

**Level 1: native markup, no script.** A host that never changes the colour writes the semantics by hand. This is documented and tested as "untouched by the library", not implemented:

```html
<span role="img" aria-roledescription="color swatch" aria-label="Brand blue">
  <svg width="24" height="24" aria-hidden="true"><rect width="24" height="24" fill="#336699"></rect></svg>
</span>
```

**Element:** `ui-color-swatch` is the swatch. The element carries `role="img"` itself.

```html
<ui-color-swatch color="hsl(210, 50%, 40%)" color-name="Brand blue" aria-label="Primary">
  <svg width="24" height="24" aria-hidden="true"><rect data-ui-part="paint" width="24" height="24"></rect></svg>
</ui-color-swatch>
```

```js
import '@keel/design-system/elements/color-swatch';      // registers ui-color-swatch once
const swatch = document.querySelector('ui-color-swatch');
swatch.options = { color: '#336699', colorName: 'Brand blue' };   // complete snapshot
swatch.color.toString('hexa');   // '#336699FF'  (read-only accepted Color)
swatch.cssColor;                 // 'rgba(51, 102, 153, 1)'
swatch.accessibleLabel;          // 'Brand blue, Primary'
```

**Direct attachment:** the root is the swatch element itself (any connected `HTMLElement`, for example a `span`).

```js
import { attachColorSwatch } from '@keel/design-system/behaviours/color-swatch';
const handle = attachColorSwatch(document.querySelector('#swatch'), {
  color: 'hsl(210, 50%, 40%)',
  colorName: 'Brand blue',
});
handle.update({ color: '#336699' });   // complete snapshot: colorName omitted, so the generated name returns
handle.refresh();                      // re-read host attributes and `lang`
handle.destroy();                      // idempotent
```

The package `exports` entries (`./behaviours/color-swatch`, `./elements/color-swatch`) are added by the orchestrator at integration (conventions section 2).

### 2.3 Parts and structure

| Part | Selector | Required | Repeated | Notes |
| --- | --- | --- | --- | --- |
| Swatch root | the `ui-color-swatch` element, or the element passed to `attachColorSwatch` | yes | no | Carries the semantics. Never moved, cloned or replaced. |
| Paint | `[data-ui-part="paint"]` | no | at most one | Must be an `SVGElement` (CSS-independent paint target). Only its `fill` attribute is controller-owned. PROPOSAL, subject to CI-1(a). |

- There are **no required parts**, so the element is ready as soon as it connects and its colour is valid. `partsComplete()` always returns true.
- **Nested boundaries:** the paint part is found with `optionalPart` from `controller.ts`, which skips parts inside nested instance roots (`[data-ui-root]` or any `ui-*` element). A `ui-color-swatch` nested inside another swatch's subtree does not lend its paint part to the outer swatch, and the reverse also holds.
- **Missing paint part:** fine. The swatch still exposes semantics, the read-only members and the custom property if CI-1(b) is approved.
- **Duplicate paint parts:** invalid structure. Direct attachment throws an `Error`; the element reports it with `reportError`, stays `data-ui-ready="false"` and recovers when the structure is fixed (the base re-probes on `data-ui-part` changes).
- **A paint part that is not an SVG element:** invalid structure, same handling. `fill` as a presentation attribute has no effect on HTML elements, so accepting one would silently do nothing.
- **Structure identity** for the element base is `owned(this, '[data-ui-part="paint"]')`: an array of zero or more elements. Adding, removing or replacing the paint part reattaches the controller.
- The swatch never writes children. Host content (the SVG, text, anything else) is untouched by update and destroy.

### 2.4 How the swatch exposes its colour (CI-1, decision for the orchestrator)

The shared rules forbid decorative styles in this phase, and a swatch is the one component whose *content* is a colour. Three exposure channels are specified. The first is unconditional; the other two need approval.

1. **Semantics and read-only data (always).** `role="img"`, `aria-roledescription`, `aria-label` and the read-only members `color`, `cssColor`, `resolvedName` and `accessibleLabel` (3.3). A host that wants to paint can read `cssColor` and write its own `style`. Painting is then entirely host-owned.
2. **Paint part (PROPOSAL, CI-1(a)).** The controller sets `fill` on the paint part to the colour's CSS string (`color.toString('css')`, for example `rgba(51, 102, 153, 0.5)`). This is an attribute, not a style, so it passes the harness rule that forbids `style` attributes. It is exactly the "native SVG fill attribute can represent data" case in the brief. It writes no checkerboard, no gradient and no `forcedColorAdjust`.
3. **Inert custom property (PROPOSAL, CI-1(b)).** The controller sets one inline custom property on the swatch root: `--ui-color-swatch-color: <css colour>`. It paints nothing by itself; host CSS opts in with `background: var(--ui-color-swatch-color)`. The reasoning for allowing it despite conventions section 8 ("no colours"): it is the swatch's *data*, not a decoration; CSS cannot read any other channel (it cannot parse `hsb(...)`, and `attr()` with colour types is not available in every engine); and without it an HTML-box swatch cannot be painted by CSS at all. The cost is one entry in `styleOwnership` and one conditional-restore rule. If the orchestrator rejects it, the swatch loses nothing semantic.

Differences from the source: the source writes `backgroundColor: color.toString('css')` and `forcedColorAdjust: 'none'` into an inline `style`. Both are appearance and are excluded (SD-13). The checkerboard behind transparent colours that Adobe's CSS examples add is also appearance and stays with the host.

### 2.5 Composition examples the tests use

A swatch inside a host-built picker item. The item, not the swatch, owns focus and selection:

```html
<div role="listbox" aria-label="Palette">
  <div role="option" id="red" tabindex="0" aria-selected="true" aria-label="Red">
    <ui-color-swatch color="#ff0000"></ui-color-swatch>
  </div>
  <div role="option" id="green" tabindex="-1" aria-selected="false" aria-label="Green">
    <ui-color-swatch color="#00ff00" aria-hidden="true"></ui-color-swatch>   <!-- decorative duplicate -->
  </div>
</div>
```

## 3. API mapping

Classifications follow `contract-compilation.md`: `behaviour`, `native-platform`, `host-rendering`, `framework-integration`, `appearance`, `compatibility`, `internal-extension`.

### 3.1 Source members to Keel

| Source symbol/member | Source behaviour/default | Classification | Keel surface and type | Ownership, update and reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `ColorSwatch` (forwardRef component) | Renders one `div` with role, label, id and background | behaviour | `ui-color-swatch`; `attachColorSwatch(root, options)` | Section 6, 7 | 001 to 012 | Implement |
| `ColorSwatchProps.color` / `AriaColorSwatchProps.color` | `string \| Color`; falsy falls back to `'#fff0'`; a string is parsed with `parseColor`, which throws | behaviour | Option `color?: string \| Color \| null`; attribute `color` (string only) | Precedence: explicit `.options` field, then attribute, then default (`#fff0`). `update` replaces the whole snapshot. Never reflected back to the attribute. | 001, 003, 005, 008 | Implement. Invalid input handling: SD-9. Non-string, non-Color values: SD-6. |
| `AriaColorSwatchProps.colorName` | `string`; if falsy, name is `'transparent'` when alpha is 0, else `color.getColorName(locale)` | behaviour | Option `colorName?: string`; attribute `color-name` | As above. Empty or whitespace-only string means "absent" (SD-8). | 002, 003 | Implement |
| `aria-label` | Appended after the colour name: `[colorName, aria-label].filter(Boolean).join(', ')` | behaviour | Native attribute on the root | Host input and controller output (6.3, CI-4) | 002, 006 | Implement |
| `aria-labelledby` | Becomes `` `${id} ${aria-labelledby}` `` so the swatch's own label is included first | behaviour | Native attribute on the root | Host input and controller output (6.3) | 002 | Implement |
| `aria-describedby`, `aria-details` | Passed through unchanged (`filterDOMProps` with `labelable`) | native-platform | Native attributes on the root | Host-owned; never read or written by the controller | 002 | Native equivalent |
| `id` | `useId(props.id)`: the host's id, else a generated one, always written | behaviour | Native `id` | Host id is kept. A generated id (`ui-color-swatch-<n>`) is written only when `aria-labelledby` needs a self reference and the host supplied no id (SD-14). | 002, 114 | Implement |
| (derived) role and role description | `role="img"`, `aria-roledescription` = localised `colorSwatch` ("color swatch") | behaviour | Controller-owned `role`, `aria-roledescription` on the root | Restored on destroy only if unchanged since the last write | 001, 007, 011 | Implement |
| (derived) background | `style={{backgroundColor: css, forcedColorAdjust: 'none'}}` | appearance | Replaced by CI-1 channels (2.4) | n/a | 111, 112 | Appearance deferred; SD-13 |
| `ColorSwatchRenderProps.color` | The parsed `Color`, passed to render functions | framework-integration | Read-only property `color: Color` on the element and handle | Updates with every accepted snapshot; `undefined` on the element while it is not attached | 001 | Implement as read-only member |
| `ColorSwatchProps.className`, `style`, `render` | CSS class or function, inline style or function, custom render function | framework-integration / appearance | None. Host uses `class` and `style` attributes natively | n/a | n/a | Appearance deferred (CSS) and framework-only (render functions) |
| `ColorSwatchProps.slot`, `ColorSwatchContext` | React slot name and context supplying props from a parent | framework-integration | None. A host that wants to configure several swatches sets options on each | n/a | n/a | Framework-only |
| `ClassNameOrFunction`, `StyleOrFunction`, `StyleRenderProps`, `DOMRenderFunction`, `DOMRenderProps`, `ContextValue`, `SlotProps` | React render-prop typing | framework-integration | None | n/a | n/a | Framework-only |
| `suppressHydrationWarning` | React-only flag | framework-integration | None | n/a | n/a | Framework-only |
| `useColorSwatch` | Computes the props above | behaviour | `describeColorSwatch(input)` (pure) plus `attachColorSwatch` | 3.3 | 109 | Implement |

### 3.2 Inherited DOM and global members (`GlobalDOMAttributes<HTMLDivElement>` and `dom.d.ts`), grouped

Every group below is a native platform facility. The swatch adds no listener of its own (it holds zero listeners, tested), so a host attaches whatever it wants with `addEventListener` and nothing the swatch does interferes.

| Group (exact members) | Classification | Keel disposition |
| --- | --- | --- |
| Attributes `dir`, `hidden`, `inert`, `translate` | native-platform | Native attributes; host-owned; never read or written. (`hidden` and `inert` follow the browser; `aria-hidden="true"` is the supported way to make a duplicate decorative.) |
| Attribute `lang` | native-platform | Native attribute, host-owned. **Read** by `localeOf` to choose the language for the generated name and number formatting (K19). Observed so a change on the root re-resolves the name; a change on an ancestor needs `refresh()` (113). |
| Click family: `onClick`, `onClickCapture`, `onAuxClick`, `onAuxClickCapture`, `onContextMenu`, `onContextMenuCapture`, `onDoubleClick`, `onDoubleClickCapture` | framework-integration | Native `addEventListener`; the swatch never cancels or consumes them. |
| Mouse family: `onMouseDown`, `onMouseEnter`, `onMouseLeave`, `onMouseMove`, `onMouseOut`, `onMouseOver`, `onMouseUp` and the `Capture` variants that exist (`MouseDown`, `MouseMove`, `MouseOut`, `MouseOver`, `MouseUp`) | framework-integration | Native listeners. |
| Touch family: `onTouchCancel`, `onTouchEnd`, `onTouchMove`, `onTouchStart` and their `Capture` variants | framework-integration | Native listeners. |
| Pointer family: `onPointerDown`, `onPointerMove`, `onPointerUp`, `onPointerCancel`, `onPointerEnter`, `onPointerLeave`, `onPointerOver`, `onPointerOut`, `onGotPointerCapture`, `onLostPointerCapture` and the `Capture` variants of every one except `onPointerEnter` and `onPointerLeave` | framework-integration | Native listeners. The swatch never captures a pointer. |
| Scroll and wheel: `onScroll`, `onScrollCapture`, `onWheel`, `onWheelCapture` | framework-integration | Native listeners. |
| Animation: `onAnimationStart`, `onAnimationEnd`, `onAnimationIteration` and `Capture` variants | framework-integration | Native listeners. |
| Transition: `onTransitionCancel`, `onTransitionEnd`, `onTransitionRun`, `onTransitionStart` and `Capture` variants | framework-integration | Native listeners. |

### 3.3 Keel members added or fixed by this contract

| Member | Where | Type | Meaning |
| --- | --- | --- | --- |
| `attachColorSwatch(root, options?)` | behaviour module | `(root: HTMLElement, options?: ColorSwatchOptions) => ColorSwatchHandle` | Throws for a disconnected root, a duplicate attachment, invalid structure or an invalid colour. Nothing is left behind when it throws. |
| `ColorSwatchOptions` | behaviour module | `{ color?: string \| Color \| null; colorName?: string }` | Complete snapshot. Omitted fields revert to defaults. |
| `ColorSwatchHandle` | behaviour module | `Controller<ColorSwatchOptions> & { readonly color: Color; readonly cssColor: string; readonly resolvedName: string; readonly accessibleLabel: string }` | `color`: accepted colour. `cssColor`: `color.toString('css')`. `resolvedName`: the colour name in effect (override, `transparent` or generated). `accessibleLabel`: the exact string written to `aria-label`. |
| `describeColorSwatch(input)` | behaviour module | `({ color?, colorName?, label?, locale }) => { color: Color; name: string; label: string; roleDescription: string }` | The pure naming rule, shared by the controller and the tests. It throws `ColorError` for an invalid colour. |
| `UiColorSwatchElement` | element module | extends `UiElement<ColorSwatchOptions, ColorSwatchHandle>` | Read-only getters `color`, `cssColor`, `resolvedName`, `accessibleLabel`; each returns `undefined` while the element is not attached. No setters: the colour is set through `.options` or the `color` attribute. |
| Colour model re-export | behaviour module | everything in section 4.1 | PROPOSAL, CI-3. |

There is deliberately **no** `value`, `defaultValue`, `selected`, `checked`, `name`, `form`, `disabled`, `readOnly`, `required` or `invalid` member. The brief says a shared option name confers no unsupported behaviour, and the swatch has none of these (tested in `COLOR-SWATCH-005`).

## 4. Shared module: `src/internal/color.ts`

This is the framework-independent colour model. It is pure: no top-level `window`, `document` or `HTMLElement`, no React, no DOM types in its signatures. It imports only `./locale` (for the cached `numberFormatter`) and therefore `@internationalized/number`, which is already approved (decision D-007) and has no DOM dependency. "Importable without a DOM" is proved by loading the behaviour module in a module worker in all three engines (`COLOR-SWATCH-108`).

### 4.1 Complete exported interface

```ts
// Names and unions: identical to the source (react-stately/src/color/types.ts).
export type ColorFormat = 'hex' | 'hexa' | 'rgb' | 'rgba' | 'hsl' | 'hsla' | 'hsb' | 'hsba';
export type ColorSpace = 'rgb' | 'hsl' | 'hsb';
export type ColorChannel =
  | 'hue' | 'saturation' | 'brightness' | 'lightness' | 'red' | 'green' | 'blue' | 'alpha';
export interface ColorChannelRange { minValue: number; maxValue: number; step: number; pageSize: number }
export type ColorAxes = { xChannel: ColorChannel; yChannel: ColorChannel; zChannel: ColorChannel };

export const COLOR_SPACES: readonly ColorSpace[];       // ['rgb', 'hsl', 'hsb']
export const COLOR_FORMATS: readonly ColorFormat[];     // the eight formats above, in that order
export const COLOR_CHANNELS: readonly ColorChannel[];   // the eight channels, in the order above
export function isColorSpace(value: unknown): value is ColorSpace;
export function isColorFormat(value: unknown): value is ColorFormat;
export function isColorChannel(value: unknown): value is ColorChannel;

// Immutable colour value. Instances are frozen. Same 15 members as the source Color, plus `equals`.
export interface Color {
  toFormat(format: ColorFormat): Color;
  toString(format?: ColorFormat | 'css'): string;               // default 'css'
  clone(): Color;
  toHexInt(): number;
  getChannelValue(channel: ColorChannel): number;
  withChannelValue(channel: ColorChannel, value: number): Color;
  getChannelRange(channel: ColorChannel): ColorChannelRange;
  getChannelName(channel: ColorChannel, locale: string): string;
  getChannelFormatOptions(channel: ColorChannel): Intl.NumberFormatOptions;
  formatChannelValue(channel: ColorChannel, locale: string): string;
  getColorSpace(): ColorSpace;
  getColorSpaceAxes(xyChannels: { xChannel?: ColorChannel; yChannel?: ColorChannel }): ColorAxes;
  getColorChannels(): [ColorChannel, ColorChannel, ColorChannel];
  getColorName(locale: string): string;
  getHueName(locale: string): string;
  equals(other: Color): boolean;                                // Keel addition; same as colorsEqual(this, other)
}

export type ColorErrorReason = 'syntax' | 'type' | 'channel' | 'format' | 'space' | 'value' | 'locale';
export class ColorError extends Error {
  readonly name: 'ColorError';
  readonly reason: ColorErrorReason;
  readonly input?: unknown;
}

// Construction and conversion between representations
export function parseColor(value: string): Color;                       // throws ColorError('syntax' | 'type')
export function tryParseColor(value: unknown): Color | null;            // never throws
export function normalizeColor(value: string | Color): Color;           // string -> parseColor; Color -> same object; foreign structural Color -> rebuilt (see 4.8)
export function isColor(value: unknown): value is Color;                // brand check, see 4.8
export function getColorChannels(space: ColorSpace): [ColorChannel, ColorChannel, ColorChannel];
export function normalizeHue(hue: number): number;                      // wraps into [0, 360); exactly 360 is kept as 360

// Comparison
export function colorsEqual(a: Color, b: Color): boolean;               // same space and identical channels and alpha
export function colorIdentity(color: Color): string;                    // color.toString('hexa'): the 8-bit sRGB identity used for de-duplication

// Names and strings (locale-aware)
export function getAccessibleColorName(color: Color, locale: string): string;   // alpha 0 -> localised "transparent"; else color.getColorName(locale)
export type ColorStringKey = keyof ColorStrings;                                 // see 4.9
export function getColorString(key: ColorStringKey, locale: string): string;
export function registerColorStrings(locale: string, strings: Partial<ColorStrings>): () => void;
export function resolveColorLocale(locale: string): string;                      // see 4.9
```

`ColorStrings` is the dictionary shape in 4.9. Everything above is exported from `color.ts`; the behaviour module re-exports it unchanged (CI-3). `normalizeColor`, `normalizeHue` and `getColorChannels` exist in the source file; the rest of the "Construction", "Comparison" and "Names" blocks are Keel additions that the other colour families need (they are listed so nobody forks them: CI-9).

### 4.2 Value model and invariants

- A colour is one of three kinds, `rgb`, `hsl` or `hsb`, each holding three channels and an `alpha`. The kind is what `getColorSpace()` returns and is preserved by `withChannelValue`, `clone` and same-space `toFormat`.
- Channel invariants for every colour a caller can obtain: every value is a finite number; `alpha` is in `[0, 1]`; `red`, `green`, `blue` are in `[0, 255]`; `hue` is in `[0, 360]`; `saturation`, `lightness`, `brightness` are in `[0, 100]`. RGB channels are *not* forced to integers when they arrive as fractions (`rgb(1.5, 2, 3)` keeps 1.5), exactly as the source does. Formatting rounds them (SD-2).
- Instances are frozen and every operation returns a new colour. `toFormat` to the colour's own space returns an equal colour (the source returns `this`; callers must not depend on identity).
- No operation mutates its receiver, its arguments or module state, apart from `registerColorStrings` (4.9).

### 4.3 Parsing: what is supported and what is rejected

`parseColor(value)` accepts exactly the grammar below. Everything else throws `ColorError` with `reason: 'syntax'` (a non-string argument throws with `reason: 'type'`), and `tryParseColor` returns `null`. Function names are lower case only, as in the source. No leading or trailing whitespace around the whole string is accepted (as in the source). Named colours (`red`), `transparent`, `currentcolor`, `color()`, `lab()`, `oklch()` and the space-separated CSS Color 4 syntax (`hsl(210 50% 40%)`) are **not supported** and are rejected; the source rejects all of them too. This is the "bounded colour model" the audit calls for, not a claim to parse CSS.

```
number    = [+-]? ( digit+ ( "." digit+ )? | "." digit+ )          // decimal only: no exponent, no hex, no "Infinity"
ws        = space | tab | newline *                                  // allowed between tokens inside parentheses only
hex       = "#" ( hex{3} | hex{4} | hex{6} | hex{8} )               // case-insensitive digits
rgb       = ( "rgb" | "rgba" ) "(" ws number ws "," ws number ws "," ws number ( ws "," ws number )? ws ")"
hslhsb    = ( "hsl" | "hsb" ) "(" ws number ws "," ws number "%" ws "," ws number "%" ws ")"
hslahsba  = ( "hsla" | "hsba" ) "(" ws number ws "," ws number "%" ws "," ws number "%" ws "," ws number ws ")"
```

| Input | Result space | Channel handling |
| --- | --- | --- |
| `#rgb`, `#rgba` | rgb | Each digit is doubled (`#369` is `#336699`). A fourth digit is alpha. |
| `#rrggbb`, `#rrggbbaa` | rgb | Bytes are channel values. Alpha is `byte / 255`, **not rounded** (parity: `#ff000080` has alpha 0.50196...). |
| `rgb(r, g, b)` / `rgba(r, g, b, a)` | rgb | Either function name takes three or four components (CSS treats them as aliases). `r`, `g`, `b` are clamped to `[0, 255]`, `a` to `[0, 1]`. Missing alpha is 1. Percent components are rejected. |
| `hsl(h, s%, l%)` / `hsla(h, s%, l%, a)` | hsl | `h` goes through `normalizeHue`; `s`, `l` clamp to `[0, 100]`; `a` clamps to `[0, 1]`. The name decides the arity (`hsl` takes 3, `hsla` takes 4), as in the source. |
| `hsb(h, s%, b%)` / `hsba(h, s%, b%, a)` | hsb | Same rules. `hsb` and `hsba` are not CSS functions; Keel parses them because the model and the colour controls use them. |

`normalizeHue(h)` is the source function: `h === 360` stays 360; otherwise `((h % 360) + 360) % 360`. So `-30` becomes 330, `390` becomes 30, `720` becomes 0 and `360` stays 360.

Differences from the source parser, all in the direction "refuse to build a colour from text the source only matched by accident": SD-3 (anchored patterns, escaped decimal point, finite decimal numbers only, inner whitespace allowed, alpha may be any number and is clamped, `rgb` arity exactly 3 or 4 instead of "3 or more, extras silently dropped"). The reason is requirement `COLOR-SWATCH-005`: in the source, `xhsb(10,20%,30%)y` and `hsl(1x5, 50%, 40%)` match (the patterns are unanchored and use an unescaped `.`) and `hsl(1x5, ...)` builds a colour whose hue is `NaN`, which is exactly "inventing a valid colour".

### 4.4 Formatting

`toString(format)` with no argument uses `'css'`. Hexadecimal digits are upper case. Numbers are printed with JavaScript's default number-to-string except where `toFixedNumber(x, 2)` is applied, as in the source. A format not in `COLOR_FORMATS` (and not `'css'`) throws `ColorError('format')`.

| Format | rgb colour | hsl colour | hsb colour |
| --- | --- | --- | --- |
| `hex` | `#RRGGBB` | via rgb | via rgb |
| `hexa` | `#RRGGBBAA`, alpha byte is `Math.round(alpha * 255)` | via rgb | via rgb |
| `rgb` | `rgb(r, g, b)` | via rgb | via rgb |
| `rgba` | `rgba(r, g, b, a)` | via rgb | via rgb |
| `css` | `rgba(r, g, b, a)` (always the four-component form) | `hsla(h, s%, l%, a)` (always four components) | via hsl: `hsla(...)` |
| `hsl` | via hsl | `hsl(h, s%, l%)`, `s` and `l` through `toFixedNumber(.., 2)` | via hsl |
| `hsla` | via hsl | `hsla(h, s%, l%, a)` | via hsl |
| `hsb` | via hsb | via hsb | `hsb(h, s%, b%)` |
| `hsba` | via hsb | via hsb | `hsba(h, s%, b%, a)` |

"Via X" means `toFormat(X-space)` then format in that space, as the source's `default:` branches do. `toHexInt()` is `(r << 16) | (g << 8) | b` of the rgb form. `hex`, `hexa` and `toHexInt` round each rgb channel to the nearest integer and clamp it to `[0, 255]` first (SD-2); the stored channel values are unchanged.

### 4.5 Conversions

The formulas are the source's and are reproduced exactly (`Color.ts` lines 364 to 396 for rgb to hsb, 404 to 442 for rgb to hsl, 554 to 589 for hsb to hsl and rgb, 707 to 739 for hsl to hsb and rgb). In words:

- **rgb to hsb:** scale channels to 0..1, `brightness = max`, `chroma = max - min`, `saturation = brightness === 0 ? 0 : chroma / brightness`, hue by the usual sextant formula (0 when `chroma === 0`). Hue, saturation and brightness are then multiplied (360, 100, 100) and rounded to two decimals with `toFixedNumber`.
- **rgb to hsl:** `lightness = (max + min) / 2`, `saturation = chroma / (lightness < 0.5 ? max + min : 2 - max - min)`, hue as above (0 when achromatic), each rounded to two decimals after scaling.
- **hsb to hsl:** `lightness = b * (1 - s / 2)`, `saturation = (lightness === 0 || lightness === 1) ? 0 : (b - lightness) / min(lightness, 1 - lightness)`; hue kept, all rounded to two decimals.
- **hsl to hsb:** `brightness = l + s * min(l, 1 - l)`, `saturation = brightness === 0 ? 0 : 2 * (1 - l / brightness)`.
- **hsb to rgb, hsl to rgb:** the "alternative" formulas from the Wikipedia article the source cites; each channel is `Math.round(x * 255)`.
- Alpha is copied unchanged through every conversion.

Hand-checked anchor: `#336699` is `rgb(51, 102, 153)`, which converts to `hsl(210, 50%, 40%)` and `hsb(210, 66.67%, 60%)`, and both convert back to `#336699`. These are in the acceptance matrix (`COLOR-SWATCH-103`, `104`).

### 4.6 Channels, ranges and set/get

| Channel | Spaces that have it | Range (`minValue`, `maxValue`, `step`, `pageSize`) | Format options (`getChannelFormatOptions`) |
| --- | --- | --- | --- |
| `red`, `green`, `blue` | rgb | 0, 255, 1, 17 | `{style: 'decimal'}` |
| `hue` | hsl, hsb | 0, 360, 1, 15 | `{style: 'unit', unit: 'degree', unitDisplay: 'narrow'}` |
| `saturation` | hsl, hsb | 0, 100, 1, 10 | `{style: 'percent'}` |
| `lightness` | hsl | 0, 100, 1, 10 | `{style: 'percent'}` |
| `brightness` | hsb | 0, 100, 1, 10 | `{style: 'percent'}` |
| `alpha` | rgb, hsl, hsb | 0, 1, 0.01, 0.1 | `{style: 'percent'}` |

- `getChannelValue`, `withChannelValue`, `getChannelRange`, `getChannelFormatOptions` and `formatChannelValue` throw `ColorError('channel')` for a channel the colour's space does not have (for example `hue` on an rgb colour). Nothing silently falls back.
- `getChannelName(channel, locale)` is a dictionary lookup that, as in the source, does **not** check that the channel belongs to the colour's space (it is also used for labels of channels the colour could be converted into).
- `withChannelValue(channel, value)` returns a new colour with one channel changed, everything else (other channels, alpha, space) preserved. **SD-1:** the value must be a finite number (otherwise `ColorError('value')`); it is clamped to the channel range, except `hue`, which is wrapped with `normalizeHue` so it behaves like parsing does. The source applies no validation, so `withChannelValue('red', 999)` there yields an invalid colour.
- `formatChannelValue(channel, locale)` formats with `numberFormatter(locale, options)` (the shared K19 cache). Saturation, lightness and brightness are divided by 100 first because `style: 'percent'` multiplies by 100; alpha is already 0..1 and hue is formatted as degrees. Output is whatever the engine's ICU produces for that locale, so the tests compare it with `Intl.NumberFormat` computed in the same page rather than hard-coding non-English strings.

`getColorSpaceAxes({xChannel, yChannel})` returns the three channels in x, y, z order. If `xChannel` is absent it is the first colour channel that is not `yChannel`; if `yChannel` is absent it is the first that is not x; z is the remaining one. For `rgb` the default is `red, green, blue`; for `hsl` `hue, saturation, lightness`; for `hsb` `hue, saturation, brightness`. **SD-4:** a supplied channel that is not one of the colour's three channels (including `alpha`), or `xChannel === yChannel`, throws `ColorError('channel')`. The source returns a nonsensical triple.

### 4.7 Equality and identity

- `colorsEqual(a, b)` and `a.equals(b)` are true when both have the same space and strictly equal three channels and alpha. `#fff` and `#ffffff` are equal; `hsl(0, 0%, 100%)` and `#ffffff` are not (different spaces).
- `colorIdentity(color)` is `color.toString('hexa')`, so `#fff`, `#ffffff`, `hsl(0, 0%, 100%)` and `hsb(0, 0%, 100%)` share one identity. `color-swatch-picker` uses this as its item identity (its brief says normalised hexa).

### 4.8 Brand check and foreign colours

`isColor(value)` is a brand check: a registered symbol (`Symbol.for('keel.ui.color.v1')`) set on every instance. A symbol registered with `Symbol.for` survives two bundled copies of the module in one page, which the resource ledger already needs for the same reason. `normalizeColor(value)`:

1. string: `parseColor(value)`;
2. branded colour: returned as is;
3. any other object with a function `getColorSpace` and a function `toString` (a structurally compatible `Color` from another implementation, for example React Aria's): rebuilt through `parseColor(value.toString('rgba' | 'hsla' | 'hsba'))` chosen by `getColorSpace()`, so the colour keeps its space (SD-11, an extension, not a difference);
4. anything else: `ColorError('type')`.

### 4.9 Colour names, strings and locale

`getColorName(locale)` ports the source's OKLCH algorithm unchanged:

1. Convert to OKLCH through linear sRGB, XYZ and OKLab with the source's matrices (`Color.ts` lines 795 to 877).
2. `l > 0.999` is **white**; `l < 0.001` is **black** (but see SD-5).
3. Otherwise find the hue word. Chroma below `0.001` is **gray**. For chromatic colours, walk the table `[0 pink] [15 red] [48 orange] [94 yellow] [135 green] [175 cyan] [264 blue] [284 purple] [320 magenta] [349 pink]`; the colour belongs to the entry with `hue <= h < nextHue` (the last entry ends at 360). An `orange` hue with lightness below `0.68` becomes **brown**; otherwise its lightness is shifted by `l - 0.68 + 0.55`. If `h` is more than halfway to the next entry and the two names differ, the name becomes the pair (`red orange`). A `yellow` with lightness below `0.85` becomes **yellow green**. The hue word is lower-cased with the locale.
4. Chroma word: `0.001 <= c <= 0.1` gives **pale** when lightness is at least `0.7` and **grayish** otherwise; `c >= 0.15` gives **vibrant**; otherwise none.
5. Lightness word: below `0.3` **very dark**, below `0.55` **dark**, below `0.7` none, below `0.85` **light**, otherwise **very light**.
6. If alpha is below 1, format `transparentColorName` (`{lightness} {chroma} {hue}, {percentTransparent} transparent`) with `percentTransparent` equal to `numberFormatter(locale, {style: 'percent'}).format(1 - alpha)`. Otherwise format `colorName` (`{lightness} {chroma} {hue}`). Runs of whitespace collapse to a single space and the result is trimmed.

`getHueName(locale)` returns step 3's hue word only.

`getAccessibleColorName(color, locale)` is the rule from `useColorSwatch`: alpha exactly 0 gives the localised string `transparent`; anything else gives `color.getColorName(locale)`. A colour whose alpha is tiny but not 0 is named normally, so the phrase can read "100% transparent" because the percentage is rounded to a whole number. That is source behaviour and is kept; it is noted as a known edge, not hidden.

Strings:

```ts
export interface ColorStrings {
  // channel names (also reused, lower-cased, as hue words for red/green/blue)
  hue: string; saturation: string; lightness: string; brightness: string;
  red: string; green: string; blue: string; alpha: string;
  // name templates ({lightness} {chroma} {hue} and {percentTransparent} placeholders)
  colorName: string; transparentColorName: string;
  // lightness and chroma words
  'very dark': string; dark: string; light: string; 'very light': string;
  pale: string; grayish: string; vibrant: string;
  // achromatic and hue words
  black: string; white: string; gray: string;
  pink: string; 'pink red': string; 'red orange': string; brown: string; orange: string;
  'orange yellow': string; 'brown yellow': string; yellow: string; 'yellow green': string;
  'green cyan': string; cyan: string; 'cyan blue': string; 'blue purple': string;
  purple: string; 'purple magenta': string; magenta: string; 'magenta pink': string;
  // from @react-aria/color
  colorSwatch: string;     // aria-roledescription, "color swatch"
  transparent: string;     // accessible name when alpha is 0, "transparent"
}
```

- Built-in dictionary: en-US only, values copied from the two source `en-US.json` files (CI-2, SD-10).
- `registerColorStrings(locale, strings)` adds a partial dictionary for a locale and returns a disposer that removes exactly that registration. Several registrations for one locale stack; lookup uses the most recent one that has the key. It throws `ColorError('locale')` for a locale tag that `Intl.getCanonicalLocales` rejects. The registry is module state and holds no resource (CI-8).
- `resolveColorLocale(locale)` chooses which dictionary applies: an exact (case-insensitive) match among registered locales, then any registered locale with the same language subtag, then `en-US`. A missing key in the chosen dictionary falls back to `en-US` key by key. An invalid locale tag (including the empty string) resolves to `en-US` instead of throwing (SD-7; the source would throw `RangeError` from `Intl`).
- Number and percent formatting always uses the *requested* locale (made valid as above), not the dictionary locale, so `lang="de"` gives German number formatting around English words until German strings are registered.

### 4.10 Error contract

| Call | Bad input | Result |
| --- | --- | --- |
| `parseColor` | not a string | `ColorError('type')` |
| `parseColor` | any string outside the grammar in 4.3 | `ColorError('syntax')`, message `Invalid color value: <input>` |
| `tryParseColor` | anything | `null` for every failure above |
| `normalizeColor` | not a string, not a Color, not a foreign structural Color | `ColorError('type')` |
| `toString`, `toFormat` | format not in `COLOR_FORMATS` (and not `'css'` for `toString`) | `ColorError('format')` |
| `getChannelValue` and the other channel methods | channel not in this colour's space (or not a channel name at all) | `ColorError('channel')` |
| `withChannelValue` | `NaN`, `+-Infinity`, or not a number | `ColorError('value')` |
| `getColorSpaceAxes` | foreign, `alpha`, or duplicate axis | `ColorError('channel')` |
| `getColorChannels` | unknown space | `ColorError('space')` |
| `registerColorStrings` | invalid locale tag | `ColorError('locale')` |
| `getColorName`, `getHueName`, `getChannelName`, `formatChannelValue` | invalid locale tag | falls back to en-US (SD-7) |

## 5. Value channels and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Displayed colour (`color`) | n/a. The source defines a display colour, not `value`/`defaultValue`. There is nothing for a user to request. `color` is plain configuration. | `#fff0` (transparent white) when absent | none | Immediate on `.options`, the `color` attribute or `update()`; invalid input is rejected whole (7.3) | n/a | none |
| Colour name override (`colorName`) | n/a, configuration | absent (generated name) | none | Immediate | n/a | none |

The swatch dispatches **no** custom events, is not form-associated, renders no input and contributes nothing to `FormData`. A `ui-color-swatch` inside a `<form>` leaves `new FormData(form)` unchanged (tested). Controlled/uncontrolled value ownership does not apply, so the control-mode rule (`update` may not switch it) has nothing to protect. `COLOR-SWATCH-009` records this as not applicable with the reason, and tests the one thing that can still go wrong: that options updates, attribute changes and refreshes emit no registered `ui-*` event.

## 6. DOM ownership and semantics

### 6.1 Ownership table

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Swatch root | `class`, `title`, `lang`, `dir`, `hidden`, `inert`, `tabindex`, `aria-hidden`, `aria-describedby`, `aria-details`, any `data-*`, `id` when the host supplies one, all children | `role="img"`, `aria-roledescription`, `data-ui-root="color-swatch"` (from `lifetime`), a generated `id` (only when needed), the custom property `--ui-color-swatch-color` (CI-1(b)) | none | Each attribute is restored to its original value or presence on destroy only if it still equals the controller's last write (`life.attr`, `life.style`). |
| Swatch root, `aria-label` and `aria-labelledby` | The host's own label text and label references, read as **input** | The composed values written as **output** | none | Special rule in 6.3: on destroy the *latest host value* is written back first, so a later host edit survives and nothing stale returns. |
| Paint part | the element, its other attributes and children | `fill` (CI-1(a)) | none | `fill` restored to its original value or removed on destroy only if still equal to the last write. A host `fill` written later survives. |
| Nested instance roots | everything | nothing | n/a | Not queried by the outer swatch. |

### 6.2 Roles, names and descriptions

- The root is a graphic image: `role="img"`, `aria-roledescription` equal to the localised `colorSwatch` string ("color swatch" in en-US), as in the source.
- **Accessible name** is `aria-label` (written by the controller) and, when the host supplied `aria-labelledby`, a reference list that starts with the swatch's own id (6.3), exactly as the source does.
- **Composition rule** (`describeColorSwatch`): `name = colorName` when it contains a non-whitespace character; otherwise `name = getAccessibleColorName(color, locale)`. `label = [name, hostLabel].filter(Boolean).join(', ')` where `hostLabel` is the host's `aria-label` with surrounding whitespace removed (SD-8: whitespace-only counts as empty). The result is never empty because `name` is never empty.
- **Description** is the host's: `aria-describedby` and `aria-details` are never touched.
- **No colour supplied** displays `#fff0` and is named "transparent" (source behaviour for a falsy `color`).
- **Alpha is part of the meaning** (brief, `COLOR-SWATCH-003`): a partially transparent colour reads "vibrant red, 50% transparent"; a fully transparent one reads "transparent"; alpha is never dropped, including for white and black (SD-5).
- **Focus and keyboard:** none. The swatch writes no `tabindex`, no `role` that makes it interactive, and no listeners. A surrounding picker item owns focus and selection (brief). A host `tabindex` is its own business and is never altered.
- **Decorative duplicate:** the host sets native `aria-hidden="true"` on the swatch. The controller keeps computing its label (harmless) and never writes `aria-hidden`. There is no `decorative` option (CI-7).

### 6.3 Two-way label attributes (CI-4)

`aria-label` and `aria-labelledby` are both what the host *gives* the swatch and what the controller *writes back* to it. The protocol:

1. **Observation (at event creation, before dispatch).** `attachColorSwatch`, `update` and `refresh` read from the root: `lang` through `localeOf`, `aria-label`, `aria-labelledby` and `id`. This is a read made when the event is created, in the same way a listener reads `event.target.value`. No host callback can run between the read and the dispatch, because the swatch calls no host callbacks.
2. **Adoption (inside the transition, pure).** If the observed `aria-label` differs from the controller's last write, the observed value (possibly absent) becomes the new host label. If it equals the last write it is the controller's own output and is ignored. The same rule applies to `aria-labelledby` and to `id` (a host `id` that differs from the generated one means the host now supplies an id). If a host writes exactly the string the controller last wrote, the change is invisible; that is documented and acceptable.
3. **Projection.** The controller writes `aria-label = label`. If the host label-reference list is non-empty, it writes `aria-labelledby = "<own id> <host ids>"` (de-duplicated, the own id first, the own id dropped from the host list if the host already included it). The own id is the host's `id`, or a generated `ui-color-swatch-<n>` when the host supplied none (the counter is per document and the candidate is checked against `document.getElementById` so it never collides; SD-14). With no host reference list the controller writes nothing to `aria-labelledby` and no generated `id`.
4. **Destroy.** Before the shared restore runs, the controller writes back the latest adopted host value to each of the two attributes (removing it if the host had none or removed it), but only if the attribute still holds the controller's own last write. The shared restore then sees a value that differs from its last write and leaves it alone. The effect: a host edit made at any time survives, and the original value is never resurrected over a newer one. A generated `id` is removed by the ordinary restore if it is unchanged.

The host changes these two attributes after attachment all the time (`COLOR-SWATCH-002`: "update dynamically without losing host naming relationships"), which is why they are observed by the element (`observedSubtreeAttributes`).

## 7. State machines

### 7.1 Why there is a machine at all

The brief says static swatches need no added interaction lifecycle, and that is true: there is no pointer, keyboard, timer, request or popup. What remains is the lifecycle of the dynamic binding, and it has real state: the accepted colour and name override, the host values adopted so far, the controller's last writes (needed by the adoption rule in 6.3), and a destroyed flag that stops stale handles from writing. Conventions section 5 says all of that goes through `defineMachine`/`createOwner`, so it does. It is a single flat machine with two states. No interaction machine is added, and none is needed.

### 7.2 Swatch owner (`color-swatch`), one per attachment

**States:** `active` (initial and the only working state) and `destroyed`.

**Context (immutable snapshot):**

| Field | Meaning |
| --- | --- |
| `color: Color` | Accepted colour (parsed, never a string) |
| `nameOverride: string` | Trimmed `colorName`, or `''` |
| `locale: string` | Last observed locale (`localeOf`) |
| `hostLabel: string \| null` | Adopted host `aria-label`, `null` when absent |
| `hostLabelledBy: string \| null` | Adopted host `aria-labelledby` |
| `hostId: string` | The host's own id, `''` when none |
| `generatedId: string \| null` | Generated id the controller owns |
| `name`, `label`, `labelledBy`, `css` | Derived outputs (functions of the fields above) |
| `writtenLabel`, `writtenLabelledBy: string \| null` | What the controller last wrote (for adoption); `null` means "has not written" |

**Events**

| Event | Payload | Sent by |
| --- | --- | --- |
| `UPDATE` | `{ color: Color, nameOverride: string, observation }` (options already parsed and validated) | `attachColorSwatch` (initial), `handle.update` |
| `REFRESH` | `{ observation }` | `handle.refresh`, the element's `refresh` effect |
| `DESTROY` | none | `handle.destroy` |

`observation` is `{ locale, label, labelledBy, id, candidateId }`, read at event creation (6.3), where `candidateId` is a free `ui-color-swatch-<n>` computed in case one is needed.

**Transition table**

| State | Event | Guard | Next state | Context change | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `active` | `UPDATE` | always (the colour was validated before the event) | `active` | Replace `color`, `nameOverride` with the new snapshot; adopt host values from the observation; recompute the derived outputs and `written*` | Commit writes `role`, `aria-roledescription`, `aria-label`, `aria-labelledby`, generated `id`, paint `fill`, custom property (conditional). No further effect. | accepted |
| `active` | `REFRESH` | observation changes any adopted host value or `locale` | `active` | Adopt, recompute | Commit as above | accepted |
| `active` | `REFRESH` | nothing changed | `active` | none | none | ignored (`unchanged`) |
| `active` | `DESTROY` | always | `destroyed` | none | Effect `release`: write back adopted host values (6.3 step 4), then `owner.stop()` and `life.destroy()` (restores owned attributes and styles conditionally, releases the attachment and machine counts) | accepted |
| `destroyed` | `UPDATE`, `REFRESH`, `DESTROY` | n/a | `destroyed` | none | none (a late `send` after `stop` is counted and dropped by the owner) | ignored (`destroyed`) |

**Initialisation.** `attachColorSwatch` runs these steps in order and leaves nothing behind if any step throws: (1) resolve and validate the colour (a pure parse; invalid input throws `ColorError`); (2) `lifetime(root, 'color-swatch')` (throws for a disconnected root or a duplicate); (3) resolve the optional paint part (a duplicate or non-SVG part destroys the lifetime and throws); (4) create the owner in `active` with an empty context; (5) register `life.defer(() => owner.stop())` and the write-back; (6) send the initial `UPDATE`.

**Invalid input is not an event.** A colour that fails validation is rejected before it is turned into an event, so the machine never sees it and state is unchanged. In `update` that rejection is reported with `reportError(ColorError)` on the root's window (not thrown, so a host callback or attribute change is not turned into an uncaught exception), the previous colour and name remain, and nothing is written (SD-9). Initial attachment throws instead. This is the "rejected, state unchanged" behaviour the conventions describe for an `update` that is not allowed.

**Effects and ordering.** `commit` (the projection) runs once per accepted step before that step's effects, as the runtime defines. The only effect is `release`. The swatch calls no host callback, starts no timer, frame, observer, capture, subscription or operation, so there is no reentrancy and no stale completion to guard. Generations are not needed. The runtime queue still serialises events.

**Resources.** While attached the swatch holds exactly one `attachments` count (`color-swatch`) and one `machines` count. It holds **zero** listeners, timers, frames, captures, subscriptions and operations. The element adds its own base owner (not counted) and one MutationObserver. All counts return to baseline after removal (tested black-box with `COLOR-SWATCH-010` and by the shared `verifyReleased`).

**Adoption and reconnect.** `adoptedCallback` is a no-op in the base: adopting an element into another document disconnects it (destroying the attachment) and reconnecting attaches a new one in the new document, which re-reads that document's `lang` and id counter.

### 7.3 Element lifecycle (shared, `UiElement`)

The element uses the shared lifecycle machine in `elements/base.ts` unchanged: `detached`, `waiting`, `attaching`, `ready`, `failed`. This family supplies:

- `family = 'color-swatch'`; `partsComplete()` always true; `structure()` returns the (possibly empty) array of owned `[data-ui-part="paint"]` elements; `attachController(options)` calls `attachColorSwatch(this, options)`; `eventOptions()` returns `{}` (no callbacks); `preserve()` is not overridden (no uncontrolled value to keep across reconnect).
- `static attributeOptions = { color: { key: 'color', type: 'string' }, 'color-name': { key: 'colorName', type: 'string' } }`.
- `static observedSubtreeAttributes = ['color', 'aria-label', 'aria-labelledby', 'lang']` (`id` is already observed by the base). `color-name` is a declared attribute and is applied through `attributeChangedCallback`, so it needs no subtree observation. `color` is observed so that correcting an invalid `color` attribute re-probes a `failed` element (CI-5). `aria-label` and `aria-labelledby` follow CI-4; `lang` re-resolves the locale.
- Read-only getters proxy to `this.handle`.

Behaviour of each lifecycle input for this family:

| Input | Outcome |
| --- | --- |
| First connect with valid options | `waiting` then `attaching` then `ready`, `data-ui-ready="true"` |
| First connect with an invalid colour | attach throws, base reports with `reportError`, `failed`, `data-ui-ready="false"`, nothing written to the root |
| Fix the `color` attribute while `failed` | the observed attribute produces a mutation, the base re-probes and attaches |
| Valid `.options` while `failed` | **known limitation until CI-5 is resolved** (the base ignores it) |
| `.options` replaced while `ready` | one `update` with the complete composed snapshot |
| Invalid colour set while `ready` (attribute or `.options`) | `update` rejects it, reports `ColorError`, previous colour stays, `data-ui-ready` stays `"true"` |
| Paint part added, removed or replaced | `structure()` changes, controller reattaches (old paint's `fill` restored, new paint painted) |
| Host `aria-label`, `aria-labelledby`, `id` or `lang` changes | mutation, `refresh()`, adoption (6.3) |
| Disconnect | destroy: write-back, restore, counts to baseline. A later reconnect re-observes the host values (including any edited while detached). |

## 8. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| `ui-color-swatch` | `data-ui-ready="true" \| "false"` | The element has attached its controller successfully | Base lifecycle machine | none |
| Root (both element and direct attachment) | `data-ui-root="color-swatch"` | Instance boundary marker | `lifetime` | none |
| Root | `role="img"`, `aria-roledescription`, `aria-label`, `aria-labelledby` | Accessible semantics | Accepted colour, name override, host values, locale | These *are* the semantics |
| Root | `--ui-color-swatch-color` (inline custom property, CI-1(b)) | The accepted colour as a CSS string, for host CSS to consume | Accepted colour | none |
| Paint part | `fill` (CI-1(a)) | The accepted colour as a CSS string | Accepted colour | none |

**Not projected, on purpose:** `data-ui-state` (no token applies: a swatch is not disabled, read-only, invalid, selected, checked, pressed, current, open or empty), `data-ui-activity`, `data-ui-result`, and every extension attribute. The audit says there are "no colour-swatch-specific `data-*` flags". The colour itself is data, not a state token, and a colour value is deliberately not mirrored into a `data-*` attribute because it would be a second copy of the truth. No registry additions are required (CI-10).

## 9. Style ownership

| Selector | Property | Owner | Purpose |
| --- | --- | --- | --- |
| none, unless CI-1(b) is approved | none | n/a | The swatch writes no geometry and no decoration |
| `ui-color-swatch` and any element passed to `attachColorSwatch` (CI-1(b) only) | `--ui-color-swatch-color` | `life.style`, restored on destroy only if unchanged | Inert data for host CSS; paints nothing by itself |

If CI-1(b) is approved, the spec passes `styleOwnership` with two entries: `{ selector: 'ui-color-swatch', properties: ['--ui-color-swatch-color'] }` and the same property for `[data-test-swatch]`, an attribute the test sets on the plain `span` it uses for direct-attachment cases (the harness matches rules with `element.matches`, so a marker attribute is enough and nothing is styled). Otherwise `styleOwnership` is empty and every inline-style check expects none. No colour, font, border, transform or animation is ever written, and `forcedColorAdjust` is not written.

## 10. Acceptance matrix

### 10.1 How the spec is built

- File: `packages/design-system/tests/browser/color-swatch.spec.js`, plain JavaScript, `componentFile` from `./support/component-file.js`, `verifyReleased: expectReleased`, `entry: '/build/elements/color-swatch.js'`, `tags: ['ui-color-swatch']`, `controlledClock: false` (the swatch has no timers; there is nothing to control). The colour model and `attachColorSwatch` are imported inside `page.evaluate` from `/build/behaviours/color-swatch.js` (CI-3).
- Browser projects: **chromium, firefox, webkit** for every case, one worker. Where output depends on ICU (locale cases) the expected text is computed with `Intl.NumberFormat` in the same page, and the case has a comment recording that engines may differ in the exact characters while the assertion holds in each.
- Reserved tag for the upgrade case: `ui-color-swatch-upgrade`, used once. Pre-upgrade properties go through `.options` (the only recovered property for this family).
- Invalid-input cases consume the reported error with `suite.consumeBrowserErrors(/Invalid color value|ColorError/)`.
- Seeded data: a small seeded generator (mulberry32) with seed `20260330` is defined in the spec; counts and the seed are in the case comments, as the browser contract requires for model-generated cases.
- Hand-derived expected names are used only where the colour sits well away from every threshold: white, black, `#808080` (gray, lightness about 0.60), `#ff0000` (OKLCH about L 0.628, C 0.258, hue 29.2: "vibrant red"), `#00ff00` (L 0.866, hue 142.5: "very light vibrant green") and `#ffff00` (L 0.968, hue 109.8: "very light vibrant yellow"). Other names are tested by invariants (107), not by golden strings, because I cannot run the source to confirm values that sit near a threshold (`#336699` has chroma about 0.099 against a 0.1 threshold, so I deliberately do not assert its name). The implementation may add further goldens only if computed by independent arithmetic and not copied from the port's own output.
- The "Cases" column counts named browser cases, expanding parameterised sets.

Browser projects for every row: `chromium, firefox, webkit` unless stated.

### 10.2 Swatch family (requirements 001 to 012)

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Cases | Case title (starts with the ID) |
| --- | --- | --- | --- | --- | --- | --- |
| COLOR-SWATCH-001 | Brief 001; `useColorSwatch` naming | hex input | `<ui-color-swatch color="#FF0000">` | `getByRole('img')` has accessible name "vibrant red"; `aria-roledescription` "color swatch"; `data-ui-ready="true"` | 1 | `001 hex colour is exposed as an image named by its colour` |
| COLOR-SWATCH-001 | same | rgb input | `color="rgb(0, 255, 0)"` | name "very light vibrant green" | 1 | `001 rgb colour names its colour` |
| COLOR-SWATCH-001 | same | hsl input | `color="hsl(60, 100%, 50%)"` | name "very light vibrant yellow" | 1 | `001 hsl colour names its colour` |
| COLOR-SWATCH-001 | same | hsb input | `color="hsb(0, 0%, 50%)"` | name "gray" (becomes `#808080`) | 1 | `001 hsb colour names its colour` |
| COLOR-SWATCH-001 | same | every alpha syntax | Inputs `#ff000080`, `rgba(255, 0, 0, 0.5)`, `hsla(0, 100%, 50%, 0.5)`, `hsba(0, 100%, 100%, 0.5)` | each name is "vibrant red, 50% transparent" | 4 | `001 alpha input <syntax> keeps its transparency in the name` |
| COLOR-SWATCH-001 | same | achromatic extremes | `#FFFFFF`; `#000000` | names "white"; "black" | 2 | `001 white names white`, `001 black names black` |
| COLOR-SWATCH-001 | same | `Color` object input | `.options.color = parseColor('hsl(0, 100%, 50%)')` set before connect | same name as the string form; `swatch.color` equals the supplied object's colour | 1 | `001 a Color object is accepted like its string` |
| COLOR-SWATCH-001 | "accepted colour data agree" | read-only data | For each of the eight inputs above | `swatch.color.toString('hexa')`, `swatch.cssColor`, `swatch.resolvedName` and `swatch.accessibleLabel` agree with the DOM `aria-label` and the paint `fill` | 1 | `001 readouts agree with the rendered semantics` |
| COLOR-SWATCH-002 | Brief 002; `colorName` | override | `color-name="Brand blue"` on a red swatch | `aria-label` and accessible name are "Brand blue", not "vibrant red" | 1 | `002 colour name overrides the generated name` |
| COLOR-SWATCH-002 | same | dynamic override | Change the `color-name` attribute, then set `.options` with another name | name follows each change; no restart of the element; `data-ui-ready` stays `"true"` | 1 | `002 colour name updates dynamically` |
| COLOR-SWATCH-002 | same | clearing | Remove the attribute / replace options without `colorName` | generated name returns | 1 | `002 clearing the colour name restores the generated name` |
| COLOR-SWATCH-002 | same | empty override | `color-name=""` and `colorName: '   '` | treated as absent (generated name) | 1 | `002 an empty colour name counts as absent` |
| COLOR-SWATCH-002 | "host naming relationships" | host `aria-label` | `aria-label="Primary"` on a red swatch; then host changes it to "Secondary"; then removes it | name "vibrant red, Primary", then "vibrant red, Secondary", then "vibrant red" | 1 | `002 host aria-label is appended and follows host edits` |
| COLOR-SWATCH-002 | same | `aria-labelledby` composition | `aria-labelledby="cap"` pointing at `<span id="cap">Caption</span>`, no `id` on the swatch | swatch gets a generated `id`; `aria-labelledby` is `"<id> cap"`; accessible name is the label followed by "Caption" | 1 | `002 aria-labelledby keeps the host reference and adds the swatch itself` |
| COLOR-SWATCH-002 | same | host id wins; id lifecycle | Same, with `id="mine"`; then remove `aria-labelledby` | no id generated; `aria-labelledby` is `"mine cap"`; after removal it is absent | 1 | `002 a host id is kept and labelledby follows the host` |
| COLOR-SWATCH-002 | same | description untouched | `aria-describedby="note"`, `aria-details="more"` | both attributes unchanged after attach, update and destroy; `toHaveAccessibleDescription` equals the note text | 1 | `002 host description relationships are never touched` |
| COLOR-SWATCH-002 | SD-8 | whitespace host label | `aria-label="   "` | name has no trailing comma or space | 1 | `002 a whitespace-only host label is ignored` |
| COLOR-SWATCH-003 | Brief 003 | fully transparent, rgba | `color="rgba(0, 0, 0, 0)"` | accessible name "transparent"; `swatch.color.getChannelValue('alpha')` is 0; alpha not discarded | 1 | `003 an alpha-zero rgba is named transparent` |
| COLOR-SWATCH-003 | same | fully transparent, hexa | `color="#0000"` and `color="#ff000000"` | name "transparent" | 2 | `003 an alpha-zero hex is named transparent` |
| COLOR-SWATCH-003 | source default | no colour | no `color` attribute, no options | name "transparent"; `cssColor` is `rgba(255, 255, 255, 0)`; ready | 1 | `003 no colour displays the transparent default` |
| COLOR-SWATCH-003 | same | partial alpha | `rgba(255, 0, 0, 0.5)`; `rgba(255, 0, 0, 0.25)` | names end with ", 50% transparent" and ", 75% transparent" (the phrase reports transparency, which is `1 - alpha`) | 2 | `003 partial alpha is reported in the name` |
| COLOR-SWATCH-003 | SD-5 | white and black with alpha | `rgba(255, 255, 255, 0.5)`; `rgba(0, 0, 0, 0.25)` | "white, 50% transparent"; "black, 75% transparent" | 2 | `003 transparent white and black keep their transparency` |
| COLOR-SWATCH-003 | same | opaque | alpha 1 colours | the name never contains "transparent" | 1 | `003 an opaque colour has no transparency phrase` |
| COLOR-SWATCH-003 | same | data keeps alpha | `rgba(255, 0, 0, 0.5)` | `cssColor` is `rgba(255, 0, 0, 0.5)`; paint `fill` identical | 1 | `003 alpha is kept in the colour data` |
| COLOR-SWATCH-003 | K19 | locale and percent | `lang="de"` on a half-transparent red | percent text equals `Intl.NumberFormat('de', {style: 'percent'}).format(0.5)` (engine ICU decides the exact characters); the words are English (CI-2) | 1 | `003 transparency percentage follows the locale` |
| COLOR-SWATCH-004 | Brief 004 | in a picker item | The listbox from 2.5 | Tab from the sentinel reaches the option, not the swatch; the swatch has no `tabindex`; `swatch.tabIndex` is -1; focus stays on the option | 1 | `004 a swatch inside a picker item adds no focus stop` |
| COLOR-SWATCH-004 | same | decorative duplicate | Second swatch with `aria-hidden="true"` | `getByRole('img')` finds one image; the option names are unchanged | 1 | `004 a hidden decorative duplicate leaves the accessible tree unchanged` |
| COLOR-SWATCH-004 | same | no notification | Real click, pointer down and up, and key presses (focus is on the option) over the swatch, with capture listeners on the document for every registered `ui-*` event | zero registered events; option `aria-selected` unchanged | 1 | `004 interacting with a swatch emits no selection or value event` |
| COLOR-SWATCH-004 | same | no state projection | Inspect the swatch | no `data-ui-state`, `data-ui-activity`, `data-ui-result`, `aria-selected`, `aria-checked`, `aria-pressed` | 1 | `004 a swatch projects no interactive state` |
| COLOR-SWATCH-004 | same | host tabindex | Host sets `tabindex="0"` | attribute unchanged after update and destroy (host-owned) | 1 | `004 a host tabindex is never rewritten` |
| COLOR-SWATCH-005 | Brief 005; SD-3, SD-9 | each unsupported class, element | Strings `banana`, `red`, `#12345`, `rgb(1, 2)`, `hsl(210 50% 40%)`, `hsl(1x5, 50%, 40%)` as `color` | `data-ui-ready="false"`; a `ColorError` was reported; **no** `role`, `aria-label`, `fill`, custom property or `data-ui-root` was written (no invented colour) | 6 | `005 swatch rejects <string>` |
| COLOR-SWATCH-005 | same | recovery by attribute | After a rejected string, set `color="#00ff00"` | becomes ready with the right name and semantics | 1 | `005 correcting the colour attribute recovers the swatch` |
| COLOR-SWATCH-005 | same | invalid attribute while ready | Ready red swatch, set `color="banana"` | error reported; still "vibrant red"; ready stays true | 1 | `005 an invalid attribute update keeps the previous colour` |
| COLOR-SWATCH-005 | same | invalid `.options` while ready | Same through `.options = {color: 'banana'}` | same | 1 | `005 an invalid options update keeps the previous colour` |
| COLOR-SWATCH-005 | same | direct attach | `attachColorSwatch(span, {color: 'banana'})` | throws `ColorError`; root has no `data-ui-root` and no attributes; attachment count unchanged; a later valid attach works | 1 | `005 direct attachment with an invalid colour throws and leaves nothing behind` |
| COLOR-SWATCH-005 | same | direct update | Attached handle, `update({color: 'banana'})` | does not throw; error reported; colour unchanged | 1 | `005 direct update with an invalid colour reports and keeps state` |
| COLOR-SWATCH-005 | SD-6 | wrong types | `.options.color` of `5`, `0`, `false`, `{}` and `[]` | each reported as `ColorError('type')`; none displayed | 5 | `005 colour of type <type> is rejected` |
| COLOR-SWATCH-005 | brief: "no selection/form API" | absent API | Inspect element and handle; place the element in a form | no `value`, `defaultValue`, `checked`, `selected`, `name`, `form`, `disabled`, `readOnly`, `required`, `invalid` own or prototype member; `FormData(form)` has no entries from the swatch; no `<input>` created | 1 | `005 the swatch has no selection or form API` |
| COLOR-SWATCH-006 | Brief 006 | direct attach, update, destroy | Plain `span` with host `aria-label="Primary"`, `role="presentation"`; attach, update colour, destroy | owned attributes appear; update changes them; after destroy every attribute has its original value (`role="presentation"`, `aria-label="Primary"`), no `data-ui-root`, `aria-roledescription` or generated id remain | 1 | `006 direct attachment writes and restores owned attributes` |
| COLOR-SWATCH-006 | same; 6.3 | host label edited then destroyed (unobserved) | After attach, host sets `aria-label="Secondary"`; destroy without refresh | attribute is "Secondary" | 1 | `006 a host label written after attach survives destroy` |
| COLOR-SWATCH-006 | same; 6.3 | host label edited, refreshed, then destroyed | Same, `refresh()` first | attribute is "Secondary", not the composed value and not the original "Primary" | 1 | `006 an adopted host label is written back on destroy` |
| COLOR-SWATCH-006 | same | host role and fill | Host changes `role` on the root and `fill` on the paint part after attach; destroy | both host writes remain | 1 | `006 later host writes to role and fill survive destroy` |
| COLOR-SWATCH-006 | same | host content | Root with text and an SVG child; update and destroy | child nodes are the same objects with the same content | 1 | `006 host content is never replaced` |
| COLOR-SWATCH-006 | same | idempotent destroy, stale handle | Destroy twice; call `update` and `refresh` on the old handle; attach again to the same root and use the old handle | no throw; no writes from the old handle; the new attachment is unaffected | 1 | `006 destroy is idempotent and a stale handle cannot write` |
| COLOR-SWATCH-006 | same | rejected attach | Attach twice to one root; attach to a disconnected element | second attach throws "already attached"; disconnected throws; first attachment unaffected | 1 | `006 duplicate and disconnected attachments are rejected` |
| COLOR-SWATCH-007 | Brief 007 | innerHTML initialisation | Mount markup with `color`, `color-name`, `aria-label`, a labelling element and a paint SVG, no styles | ready; role, names, `aria-roledescription` and relationships exist; `suite` style-boundary check passes | 1 | `007 initialises from innerHTML without any stylesheet` |
| COLOR-SWATCH-007 | same | pre-upgrade properties | Create `ui-color-swatch-upgrade`, assign `.options = {color: '#f00', colorName: 'Alarm'}`, then register a subclass of the production class | ready; name "Alarm" | 1 | `007 options assigned before upgrade are recovered` |
| COLOR-SWATCH-007 | conventions 2 | registration | Import the entry again; define a different class for `ui-color-swatch` through `register` | re-import is a no-op; a conflicting class throws the documented error | 1 | `007 registration is idempotent and conflicts fail clearly` |
| COLOR-SWATCH-007 | level 1 | static native markup | The level 1 markup from 2.2 inside the fixture beside a `ui-color-swatch` | the plain span gets no `data-ui-root` and no new attributes; `getByRole('img', {name: 'Brand blue'})` finds it | 1 | `007 native static markup works without the library` |
| COLOR-SWATCH-007 | CI-1(a) | initial paint part | `<svg><rect data-ui-part="paint" fill="#000"/></svg>` inside the swatch | `fill` equals `cssColor` after attach | 1 | `007 the paint part is painted on attach` |
| COLOR-SWATCH-007 | 2.4 | no stylesheet and no inline style | Inspect the mounted swatch | no `style` attribute (or exactly the allowed custom property under CI-1(b)); no stylesheet | 1 | `007 the swatch writes no decorative style` |
| COLOR-SWATCH-008 | Brief 008 | complete snapshot replacement | `.options = {color: '#f00', colorName: 'A'}` then `.options = {color: '#0f0'}` | "A" gone; name is the generated one for green | 1 | `008 replacing options removes stale fields` |
| COLOR-SWATCH-008 | base precedence | attribute fallback | `color-name="Attr"` plus `.options = {color: '#f00'}` | name "Attr" (options field absent, attribute applies); then `.options = {color: '#f00', colorName: 'Opt'}` gives "Opt" | 1 | `008 explicit option beats attribute beats default` |
| COLOR-SWATCH-008 | base | attribute after options | After `.options`, change the `color` attribute | attribute value is the new colour, as the base specifies | 1 | `008 a later attribute change updates its option` |
| COLOR-SWATCH-008 | refresh lifecycle | paint part replaced | Remove the paint part and add a new one | old element's original `fill` restored; new element painted | 1 | `008 a replaced paint part is repainted` |
| COLOR-SWATCH-008 | same | paint part added and removed | Add a paint part later; remove it | painted when added, restored when removed, no error | 1 | `008 a paint part added later is picked up` |
| COLOR-SWATCH-008 | nested boundary | nested swatch | Outer swatch without paint containing an inner `ui-color-swatch` with its own paint | inner paint carries the inner colour only; outer unaffected, and vice versa | 1 | `008 nested swatch parts stay with their own instance` |
| COLOR-SWATCH-008 | "one action, one notification" | write count | `MutationObserver` on the root while setting `.options` once | `aria-label` is written at most once per update; zero registered events | 1 | `008 one options update writes each owned attribute once` |
| COLOR-SWATCH-009 | Brief 009; section 5 | not applicable | n/a | Recorded as **not applicable: the swatch has no value channel**. Evidence below replaces it | 0 | n/a |
| COLOR-SWATCH-009 | same | no events | Capture listeners on the document for every registered `ui-*` name; set `.options`, change attributes, call `refresh()`, move the element | zero events | 1 | `009 options updates and refresh emit no events` |
| COLOR-SWATCH-009 | same | cancelling is meaningless | Install a listener that calls `preventDefault` on every `ui-*` event; repeat the actions | zero events were dispatched to cancel; state identical | 1 | `009 there is nothing to cancel or refuse` |
| COLOR-SWATCH-010 | Brief 010 | detach and reconnect | Detach the same element, reattach it | ready again; semantics rewritten; counts back to one attachment | 1 | `010 a reconnected swatch is attached again` |
| COLOR-SWATCH-010 | same | restoration while detached | While detached | no `role`, `aria-roledescription`, generated id, `data-ui-root`, `fill` or custom property remain; host values intact | 1 | `010 a detached swatch carries no controller writes` |
| COLOR-SWATCH-010 | 6.3 | host edit while detached | Edit `aria-label` while detached, reconnect | reconnected name uses the new host label | 1 | `010 a host label edited while detached is adopted on reconnect` |
| COLOR-SWATCH-010 | brief | replace fixture, old target | Keep a reference to the old element, replace the fixture, change the old element's options and attributes | no DOM writes to the new fixture; no error; no extra counts | 1 | `010 the previous element cannot affect a replacement` |
| COLOR-SWATCH-010 | same | same-id replacement | New swatch with the same `id`; mutate the old one's `color`, `lang` and `aria-label` | new swatch unchanged | 1 | `010 a replacement with the same id gets no old changes` |
| COLOR-SWATCH-010 | resources | black-box leak regression | Mount and remove ten times; read the ledger while attached and after | attached: `attachments` 1, `machines` 1, `listeners` 0, `timers` 0, `frames` 0, `captures` 0, `subscriptions` 0, `operations` 0; after: baseline | 1 | `010 mounting and removing leaks nothing` |
| COLOR-SWATCH-010 | 7.2 adoption | adoption into another document | Adopt the element into a same-origin iframe document with a different `lang` and connect it | attached in the new document; name uses the new document's language and id counter; nothing remains in the old document | 1 | `010 an adopted swatch attaches in its new document` |
| COLOR-SWATCH-011 | Brief 011 | two instances | Two swatches with different colours, names, host ids and one without an id | independent names; generated ids distinct; each `aria-labelledby` references its own id | 1 | `011 two swatches stay independent` |
| COLOR-SWATCH-011 | same | nested composition | Swatches inside picker items inside one listbox, plus a swatch nested in a swatch | each part query and attribute set belongs to its own instance | 1 | `011 swatches in nested compositions keep their own parts` |
| COLOR-SWATCH-011 | same | destroy restores owned writes only | Host overwrites `role` and removes `aria-roledescription` after attach; destroy | host writes preserved; untouched owned attributes restored | 1 | `011 destroy restores only attributes still equal to its last write` |
| COLOR-SWATCH-011 | same | other host changes survive | Host adds `class`, `title`, `data-x`, `aria-describedby` during the life of the swatch | all survive updates and destroy | 1 | `011 host changes to other attributes survive` |
| COLOR-SWATCH-011 | same | focus ownership | A button elsewhere has focus while swatches update and detach | focus stays on the button throughout | 1 | `011 swatch updates never move focus` |
| COLOR-SWATCH-012 | Brief 012 | repeat pass | Run the scenario list (mount, assert, unmount) over six representative fixtures, twice in the same case order | after every `innerHTML` replacement the ledger equals its recorded baseline; the failure message includes the scenario's requirement ID | 2 | `012 scenario list passes twice on one page` |
| COLOR-SWATCH-012 | same | alternative order | The same scenarios in reverse order | same | 1 | `012 scenario list passes in reverse order` |

### 10.3 Colour model (requirements 101 to 115)

These run through `page.evaluate` against `/build/behaviours/color-swatch.js` in all three engines, which doubles as evidence that the model behaves the same in each engine's `Intl`.

| Requirement ID | Source or rationale | Variant, state or transition | Setup and input | Observable result | Cases | Case title |
| --- | --- | --- | --- | --- | --- | --- |
| COLOR-SWATCH-101 | 4.3 | hex forms | `#369`, `#3698`, `#336699`, `#33669980`, upper and lower case | channels `(51, 102, 153)` in each; alpha 1, `136/255` (`#3698`, digit 8 doubled to `0x88`), 1, `128/255` | 4 | `101 parses hex of length <n>` |
| COLOR-SWATCH-101 | 4.3 | rgb forms | `rgb(51, 102, 153)`, `rgba(51,102,153,0.5)`, `rgb( 51 , 102 , 153 )`, `rgb(51, 102, 153, 0.5)` (four values under `rgb`), decimals `rgb(1.5, 2, 3)` | channels as written, alpha as given, `rgb(1.5, ...)` keeps 1.5 | 3 | `101 parses rgb and rgba in each accepted form` |
| COLOR-SWATCH-101 | SD-3 | clamping | `rgb(300, -5, 10)`, alpha 2, `hsl(210, 150%, -5%)` | clamped to range | 1 | `101 clamps out-of-range components` |
| COLOR-SWATCH-101 | 4.3 | hsl forms | `hsl(210, 50%, 40%)`, `hsla(210, 50%, 40%, 0.5)`, decimals | space `hsl`, channels as written | 2 | `101 parses hsl and hsla` |
| COLOR-SWATCH-101 | `normalizeHue` | hue wrap | hues `-30`, `390`, `360`, `720`, `0` | `330`, `30`, `360`, `0`, `0` | 1 | `101 normalises hue on parse` |
| COLOR-SWATCH-101 | 4.3 | hsb forms | `hsb(210, 66.67%, 60%)`, `hsba(210, 66.67%, 60%, 0.25)` | space `hsb`, channels as written | 2 | `101 parses hsb and hsba` |
| COLOR-SWATCH-101 | SD-3 | alpha grammar | `hsla(..., .5)`, `hsla(..., 1)`, `hsla(..., 10)`, `hsla(..., -1)` | 0.5, 1, 1 (clamped), 0 (clamped) | 1 | `101 accepts any number as alpha and clamps it` |
| COLOR-SWATCH-101 | 4.3 | whitespace | spaces and newlines inside parentheses; leading or trailing whitespace outside | inside accepted; outside rejected | 1 | `101 whitespace is allowed inside but not around the value` |
| COLOR-SWATCH-102 | 4.3, SD-3 | rejected strings (generated) | `''`, `banana`, `red`, `transparent`, `currentcolor`, `#`, `#12`, `#12345`, `#1234567`, `#gggggg`, `rgb(1, 2)`, `rgb(1, 2, 3, 4, 5)`, `rgb(1 2 3)`, `rgb(a, b, c)`, `rgb(0x10, 0, 0)`, `rgb(Infinity, 0, 0)`, `rgb(10%, 0, 0)`, `hsl(210 50% 40%)`, `hsl(210, 50, 40)`, `hsl(210deg, 50%, 40%)`, `hsl(1x5, 50%, 40%)`, `hsla(10, 20%, 30%)`, `hsl(10, 20%, 30%, 0.5)`, `xhsb(10, 20%, 30%)y`, `RGB(1, 2, 3)`, ` #fff` | `parseColor` throws `ColorError` with `reason: 'syntax'` and message `Invalid color value: ...`; `tryParseColor` returns `null` | 26 | `102 rejects <string>` |
| COLOR-SWATCH-102 | 4.10 | type errors | `parseColor` of `null`, `undefined`, `5`, `{}`, `['#fff']` | `ColorError('type')`; `tryParseColor` null | 5 | `102 parseColor rejects a <type>` |
| COLOR-SWATCH-102 | no invented colour | seeded fuzz | 400 seeded random strings built from the grammar's alphabet | every string either throws `ColorError` or parses to a colour whose channels are all finite and in range; no `NaN` ever | 1 | `102 no input produces a non-finite colour` |
| COLOR-SWATCH-102 | 4.10 | error shape | Catch a `ColorError` | `instanceof Error`, `name === 'ColorError'`, `reason`, `input` | 1 | `102 ColorError carries a reason and the input` |
| COLOR-SWATCH-103 | 4.4, hand check | every format from rgb | `#336699` to each of `hex hexa rgb rgba hsl hsla hsb hsba css` | `#336699`, `#336699FF`, `rgb(51, 102, 153)`, `rgba(51, 102, 153, 1)`, `hsl(210, 50%, 40%)`, `hsla(210, 50%, 40%, 1)`, `hsb(210, 66.67%, 60%)`, `hsba(210, 66.67%, 60%, 1)`, `rgba(51, 102, 153, 1)` | 1 | `103 formats an rgb colour in every format` |
| COLOR-SWATCH-103 | same | from hsl and from hsb | `hsl(210, 50%, 40%)`; `hsb(210, 66.67%, 60%)` to the same formats | same strings for the rgb-derived formats; `css` is `hsla(210, 50%, 40%, 1)` | 2 | `103 formats an <space> colour in every format` |
| COLOR-SWATCH-103 | 4.4 | alpha and bytes | `#ff000080` to `hexa`, `rgba`; alpha 0.5 to `hexa`; alpha `1/255` | `#FF000080`; `0.5019607843137255` in `rgba`; `80`; `01` | 1 | `103 alpha bytes round trip through hexa` |
| COLOR-SWATCH-103 | SD-2 | integer bytes | `rgb(1.5, 254.6, 300)` (clamped to 255) | `hex` is `#02FFFF`; `toHexInt` matches; stored channels still 1.5 and 254.6 | 1 | `103 hex output rounds and clamps channels` |
| COLOR-SWATCH-103 | 4.4 | `toHexInt` | `#336699` | `3368601` | 1 | `103 toHexInt returns the integer form` |
| COLOR-SWATCH-103 | 4.10 | invalid format | `toString('bogus')`, `toFormat('css')` | `ColorError('format')` | 1 | `103 an unknown format throws` |
| COLOR-SWATCH-103 | default | default format | `toString()` | same as `'css'` | 1 | `103 css is the default string` |
| COLOR-SWATCH-103 | 4.2 | clone and same space | `clone()`, `toFormat` to own space | equal colours; original unchanged | 1 | `103 clone and same-space conversion are equal copies` |
| COLOR-SWATCH-104 | 4.5 | achromatic | black, white, mid gray in each space | `hsl(0, 0%, 0%)`, `hsl(0, 0%, 100%)`, `hsb(0, 0%, 0%)`, `hsb(0, 0%, 100%)`; back to the same hex | 1 | `104 achromatic colours convert with zero hue and saturation` |
| COLOR-SWATCH-104 | 4.5 | primaries and secondaries | red, yellow, green, cyan, blue, magenta | hues 0, 60, 120, 180, 240, 300 in hsl and hsb; back to the same hex | 1 | `104 primaries and secondaries convert exactly` |
| COLOR-SWATCH-104 | `normalizeHue` | hue 0 against 360 | `hsl(0, 100%, 50%)` and `hsl(360, 100%, 50%)` | same rgb | 1 | `104 hue 0 and hue 360 are the same colour` |
| COLOR-SWATCH-104 | 4.5 | extremes | `hsl(h, s, 0%)` and `hsl(h, s, 100%)` for several `h`, `s`; `hsb(h, s, 0%)` | black or white regardless of hue and saturation | 1 | `104 zero and full lightness and brightness ignore hue and saturation` |
| COLOR-SWATCH-104 | 4.5 | round trip, grid | all `17^3 = 4913` byte triples with each channel in `{0, 17, ..., 255}` | rgb to hsl to rgb and rgb to hsb to rgb return the identical rgb. If the source's two-decimal rounding turns out to make some triple lossy, the implementation reports that triple as a finding to the orchestrator instead of narrowing the assertion silently | 1 | `104 rgb round trips through hsl and hsb on a full grid` |
| COLOR-SWATCH-104 | 4.5 | round trip, seeded | 2000 random byte triples, seed recorded | same; any failure lists the triple | 1 | `104 rgb round trips through hsl and hsb on seeded samples` |
| COLOR-SWATCH-104 | 4.5 | alpha preserved | alpha `0.37` through every conversion | unchanged | 1 | `104 alpha survives every conversion` |
| COLOR-SWATCH-105 | 4.6 | ranges | every channel in every space it belongs to | exactly the table in 4.6 (`pageSize` 17 for rgb, 15 for hue, 10 for percent channels, 0.1 for alpha) | 1 | `105 channel ranges match the specification` |
| COLOR-SWATCH-105 | 4.6 | range invariants | all ranges | `minValue < maxValue`, `step > 0`, `step <= pageSize`, `(max - min) / step` is a whole number | 1 | `105 channel ranges are internally consistent` |
| COLOR-SWATCH-105 | 4.6, 4.10 | unsupported channels | each of the 8 channels against each of the 3 spaces | supported combinations succeed; the rest throw `ColorError('channel')` from `getChannelValue`, `withChannelValue`, `getChannelRange`, `getChannelFormatOptions` and `formatChannelValue` (one case per method) | 5 | `105 <method> rejects a channel the space does not have` |
| COLOR-SWATCH-105 | 4.6 | channel lists | `getColorChannels(space)`, `color.getColorChannels()`, `getColorSpace()` | `red green blue`, `hue saturation lightness`, `hue saturation brightness` in that order; invalid space throws `ColorError('space')` | 1 | `105 colour channels are listed per space` |
| COLOR-SWATCH-105 | 4.6 | get and set | `withChannelValue` on each channel | only that channel changes; alpha and other channels preserved; original untouched; result frozen | 1 | `105 withChannelValue changes one channel and nothing else` |
| COLOR-SWATCH-105 | SD-1 | clamp | values below min, above max, at both limits | clamped to range; the limits themselves accepted | 1 | `105 withChannelValue clamps to the channel range` |
| COLOR-SWATCH-105 | SD-1 | hue wrap | hue `-30`, `390`, `360`, `720` | `330`, `30`, `360`, `0` | 1 | `105 withChannelValue wraps hue` |
| COLOR-SWATCH-105 | SD-1 | invalid values | `NaN`, `Infinity`, `-Infinity`, `'5'`, `null` | `ColorError('value')` | 1 | `105 withChannelValue rejects non-finite and non-numeric values` |
| COLOR-SWATCH-105 | 4.6 | steps | start at min, add `step` and `pageSize` repeatedly through the range for each channel using `withChannelValue` | values stay within range and reach the maximum exactly or clamp there | 1 | `105 stepping by step and page size stays within range` |
| COLOR-SWATCH-105 | 4.6 | default axes | `getColorSpaceAxes({})` per space | as listed in 4.6 | 1 | `105 default colour axes per space` |
| COLOR-SWATCH-105 | 4.6 | supplied axes | `{xChannel}`, `{yChannel}`, both, in each space | z is the remaining channel; x and y honoured; x defaults away from y | 1 | `105 colour axes honour supplied channels` |
| COLOR-SWATCH-105 | SD-4 | invalid axes | duplicate, foreign (`hue` on rgb), `alpha` | `ColorError('channel')` | 1 | `105 colour axes reject duplicate and foreign channels` |
| COLOR-SWATCH-105 | 4.6 | format options | each channel | the options in the 4.6 table | 1 | `105 channel format options match the specification` |
| COLOR-SWATCH-105 | 4.6 | formatting, en-US | `hsl(210, 50%, 40%)` and `rgba(1, 2, 3, 0.5)` | `210°`, `50%`, `40%`, `50%`, `1` (assertions computed with `Intl.NumberFormat` and also checked against these literals for `en-US`) | 1 | `105 channel values format for en-US` |
| COLOR-SWATCH-105 | K19 | formatting, other locales | `de-DE`, `fr-FR`, `ar-EG`, `ja-JP`, `en-GB` | output equals `new Intl.NumberFormat(locale, options).format(value)` computed in the page | 1 | `105 channel values format for other locales` |
| COLOR-SWATCH-106 | 4.7 | structural equality | `#fff` against `#ffffff`; different alpha; same colour in two spaces | equal; not equal; not equal | 1 | `106 colours are equal when space and channels match` |
| COLOR-SWATCH-106 | 4.7 | identity | `#fff`, `#ffffff`, `hsl(0, 0%, 100%)`, `hsb(0, 0%, 100%)`, and the same with alpha | identical `colorIdentity` for the opaque set, different with alpha | 1 | `106 colour identity is the normalised hexa` |
| COLOR-SWATCH-106 | 4.2 | immutability | `Object.isFrozen`; assignment in strict mode; `clone()` | frozen; assignment throws `TypeError`; clone equal but not identical | 1 | `106 colours are immutable` |
| COLOR-SWATCH-106 | 4.8 | foreign colour | a plain object with `getColorSpace` and `toString` returning `hsba(...)` | `normalizeColor` rebuilds an hsb colour with the same channels | 1 | `106 a structurally compatible colour is normalised` |
| COLOR-SWATCH-106 | 4.8 | not a colour | `{}`, `5`, `null` | `ColorError('type')`; `isColor` false | 1 | `106 normalizeColor rejects values that are not colours` |
| COLOR-SWATCH-106 | 4.1 | guards and constants | `isColorSpace`, `isColorFormat`, `isColorChannel`, the three constants | accept exactly the listed members | 1 | `106 guards and constants match the unions` |
| COLOR-SWATCH-107 | 4.9, hand derived | golden names | `#FFFFFF`, `#000000`, `#808080`, `#FF0000`, `#00FF00`, `#FFFF00` | `white`, `black`, `gray`, `vibrant red`, `very light vibrant green`, `very light vibrant yellow` | 6 | `107 names <colour>` |
| COLOR-SWATCH-107 | 4.9, SD-5 | alpha phrase | `rgba(255, 0, 0, 0.5)`; white and black with alpha | `vibrant red, 50% transparent`; `white, 50% transparent`; `black, 75% transparent` (alpha 0.25) | 1 | `107 alpha below one adds the transparency phrase` |
| COLOR-SWATCH-107 | invariants | seeded names | 500 seeded colours | names are non-empty, trimmed, single-spaced, free of `{` and `}`, contain "transparent" exactly when alpha is below 1, identical when called twice | 1 | `107 generated names are well formed` |
| COLOR-SWATCH-107 | `getHueName` | hue name | red, gray, orange (`#ffa500`), `#ff0000` in hsl and hsb | lower case; gray gives `gray`; hue name equals the hue word inside `getColorName` | 1 | `107 hue names are lower case and consistent with colour names` |
| COLOR-SWATCH-107 | space independence | same colour, three spaces | rgb, hsl, hsb forms of 50 seeded colours | same name | 1 | `107 the name does not depend on the colour space` |
| COLOR-SWATCH-107 | thresholds | lightness sweep | `hsl(120, 80%, L)` for `L = 0, 5, ..., 100` | lightness word rank never decreases; sequence includes `very dark`, `dark`, none, `light`, `very light` or `white`/`black` at the ends | 1 | `107 lightness words increase with lightness` |
| COLOR-SWATCH-107 | thresholds | chroma sweep | `hsl(200, S, 55%)` for `S = 0, 5, ..., 100` | gray at zero chroma; chroma words rank never decreases from none through grayish to vibrant | 1 | `107 chroma words increase with saturation` |
| COLOR-SWATCH-107 | 4.9 | unknown locale | `getColorName('xx-YY')`, `getColorName('zz')` | en-US words | 1 | `107 an unknown locale falls back to en-US words` |
| COLOR-SWATCH-107 | 4.9 | language match | `en-GB`, `en-AU` | en-US words, locale-formatted numbers | 1 | `107 a regional locale uses the language dictionary` |
| COLOR-SWATCH-107 | SD-7 | invalid tag | `''`, `'not a locale!'` | en-US result, no throw | 1 | `107 an invalid locale tag falls back instead of throwing` |
| COLOR-SWATCH-107 | CI-2 | registered strings | Register a partial `fr` dictionary (test words), name a red; dispose; name again | uses registered words for the keys it has, en-US for the rest; the disposer removes exactly that registration (registered in `trackHostCleanup` as a safety net) | 1 | `107 registered strings are used and can be removed` |
| COLOR-SWATCH-107 | CI-2 | stacked registrations | Register two dictionaries for one locale | latest registration wins per key; disposing the later one reveals the earlier | 1 | `107 stacked string registrations resolve per key` |
| COLOR-SWATCH-107 | 4.9 | channel names | `getChannelName` for all 8 channels | `Hue Saturation Lightness Brightness Red Green Blue Alpha`; channel not in the space still returns its name | 1 | `107 channel names are localisable strings` |
| COLOR-SWATCH-108 | 4.1 | importable without a DOM | Start a module worker that imports the built behaviour module, calls `parseColor`, `getColorName` and `describeColorSwatch`, and reports `typeof document` and `typeof window` | resolves with `'undefined'` for both and correct colour results in all three engines; the worker is terminated through `trackHostCleanup` | 1 | `108 the colour model and behaviour import without a DOM` |
| COLOR-SWATCH-109 | 3.3, 6.2 | naming rule table | `describeColorSwatch` for: no name / no label; name override; host label; override plus label; alpha 0; alpha 0 with override | `vibrant red`; `Brand`; `vibrant red, Primary`; `Brand, Primary`; `transparent`; `Brand` | 6 | `109 describeColorSwatch <case>` |
| COLOR-SWATCH-111 | CI-1(b) | custom property | `--ui-color-swatch-color` on the root | equals `cssColor` after attach, update and a `lang`-driven refresh; `getComputedStyle(root).getPropertyValue(...)` agrees | 1 | `111 the colour is exposed as a custom property` |
| COLOR-SWATCH-111 | same | only that property | inspect `style` | exactly one inline property, and it is on the harness allowlist | 1 | `111 the custom property is the only inline style` |
| COLOR-SWATCH-111 | same | restore | destroy; host rewrites the property first in a second case | removed on destroy when unchanged; a host value survives | 2 | `111 the custom property is restored only when unchanged` |
| COLOR-SWATCH-112 | CI-1(a), 2.3 | invalid paint part | HTML element marked `data-ui-part="paint"`; two paint parts | `data-ui-ready="false"`, error reported, nothing written; removing the extra or fixing the element recovers | 2 | `112 an invalid paint part leaves the swatch unready` |
| COLOR-SWATCH-112 | same | fill follows every space | red as hex, hsl, hsb | paint `fill` equals `cssColor` in each (`rgba(...)` or `hsla(...)`) | 1 | `112 the paint fill follows the accepted colour` |
| COLOR-SWATCH-112 | same | original fill | paint with `fill="#123"` before attach | restored on destroy and on part removal | 1 | `112 the original fill is restored` |
| COLOR-SWATCH-113 | K19 | `lang` on the root | `lang="de"` on a half-transparent swatch, then change to `en` | percent text follows the language; update on the attribute change | 1 | `113 a lang change on the root re-resolves the name` |
| COLOR-SWATCH-113 | K19 | `lang` on an ancestor | Change an ancestor's `lang`, then call `refresh()` | name updates after `refresh()` and not before (documented limitation) | 1 | `113 an ancestor lang change is picked up by refresh` |
| COLOR-SWATCH-113 | K19 | document language | `document.documentElement.lang` set through `trackHostCleanup` | name uses it when no nearer `lang` exists | 1 | `113 the document language is the fallback` |
| COLOR-SWATCH-114 | 6.3, SD-14 | generated id | two swatches with `aria-labelledby`, none with an id | ids match `ui-color-swatch-<n>`, are unique and removed on destroy | 1 | `114 generated ids are unique and removed on destroy` |
| COLOR-SWATCH-114 | same | per document | a swatch in an iframe document and one in the page | counters are independent; no collision with an existing id | 1 | `114 generated ids avoid existing ids in their own document` |
| COLOR-SWATCH-114 | same | not generated when unneeded | swatch without `aria-labelledby` | no `id` written | 1 | `114 no id is generated when none is needed` |
| COLOR-SWATCH-115 | 7.3, CI-5 | recovery by options | After a rejected initial colour, assign valid `.options` | **not asserted**: recorded as a known limitation until CI-5 is resolved; if the base is changed the case is added | 0 | n/a |

**Totals (summed from the "Cases" column by script):** 151 matrix rows, **219 named browser cases** in each of three engines: 91 for requirements 001 to 012 and 128 for the colour model and its extras (101 to 109 and 111 to 114). 25 requirement IDs carry cases. `COLOR-SWATCH-009` has one row recorded as not applicable (no value channel) beside its two event cases, and `COLOR-SWATCH-115` is a deferred row with no case. About 70 of the 219 cases are generated from a table (the 26 rejected strings, the 6 element-level rejections, the 4 alpha syntaxes, the 5 wrong colour types in the swatch and 5 in `parseColor`, the 5-method channel matrix, the 6 golden names, the 4 hex lengths and the 6 naming-rule rows), each with its own title.

### 10.4 Source requirement coverage

| Requirement | Evidence rows |
| --- | --- |
| COLOR-SWATCH-001 | 10.2 001 rows, 101, 103, 107 |
| COLOR-SWATCH-002 | 10.2 002 rows, 109, 114 |
| COLOR-SWATCH-003 | 10.2 003 rows, 107 (alpha), 113 |
| COLOR-SWATCH-004 | 10.2 004 rows |
| COLOR-SWATCH-005 | 10.2 005 rows, 102 |
| COLOR-SWATCH-006 | 10.2 006 rows |
| COLOR-SWATCH-007 | 10.2 007 rows |
| COLOR-SWATCH-008 | 10.2 008 rows |
| COLOR-SWATCH-009 | not applicable (no value channel) with the 009 event rows as the replacement evidence |
| COLOR-SWATCH-010 | 10.2 010 rows |
| COLOR-SWATCH-011 | 10.2 011 rows |
| COLOR-SWATCH-012 | 10.2 012 rows plus the orchestrator's repeat run |

### 10.5 Evidence limits, stated honestly

- The suite proves DOM and ARIA behaviour in three engines. It does not prove how any screen reader announces "vibrant red, color swatch, image". That needs manual assistive-technology checks, listed as separate validation work.
- No visual rendering is tested: the swatch is unstyled by rule, an empty custom element has no size, and no case asserts visibility or colour appearance. Whether a host's `background: var(--ui-color-swatch-color)` paints correctly is an appearance check outside this phase. The brief's "visible backgrounds" wording therefore cannot be met with evidence in this phase; the gap is recorded rather than faked.
- Non-English colour names are not covered until CI-2 is resolved. The registry mechanism is tested; real translations are not.
- The colour names near a threshold are not asserted as golden strings (see 10.1).
- Round-trip exactness over all 16.7 million byte triples is not enumerated; the grid (4913) and 2000 seeded samples are the stated boundary. I have not proved by hand that the two-decimal rounding in the conversions is lossless for every 8-bit triple; the rows assert it, and a failure is a finding to report, not something to hide.
- Requirement ID `110` is unused; its content (readouts agree with the rendered semantics) is the last row of `001`.

## 11. Assignment boundary

- **Allowed paths** (from the assignment): `src/behaviours/color-swatch/` (an `index.ts` entry, plus files such as `describe.ts`), `src/elements/color-swatch.ts`, `tests/browser/color-swatch.spec.js`, `docs/components/color-swatch.md`, `docs/implementation/contracts/color-swatch.md`, `docs/implementation/reports/color-swatch.json`, and the shared module `src/internal/color.ts`.
- **Forbidden:** everything else under `src/internal/`, `elements/base.ts`, `tests/browser/support/`, `package.json` and lockfiles, `vite.browser.config.ts`, `playwright.config.js`, `biome.json`, `src/index.ts`, and the rest of `docs/implementation/`. The colour-model re-export from the behaviour entry (CI-3) is inside my paths; the alternative route through `testing/internals.ts` is not.
- **One spec file:** `tests/browser/color-swatch.spec.js`.
- **Commands** (conventions section 10; port 43210):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43210 KEEL_TEST_OUTPUT=test-results/color-swatch npx playwright test -c playwright.config.js tests/browser/color-swatch.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43210 KEEL_TEST_OUTPUT=test-results/color-swatch npx playwright test -c playwright.config.js tests/browser/color-swatch.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/color-swatch src/elements/color-swatch.ts src/internal/color.ts tests/browser/color-swatch.spec.js
```

- **Documentation output:** `docs/components/color-swatch.md` covering the three usage levels, the colour exposure channels, the naming rule, the full colour model reference (parsing grammar, formats, channels, names, strings and locale registration) and every difference in section 12.
- **Evidence output:** `reports/color-swatch.json` in the `templates/worker-report.json` shape, with the browsers and counts that actually ran.
- **Blocked dependencies:** none. The open items are the contract issues in section 0. Items that block *dispatch* if unresolved: CI-1 (decides which cases exist), CI-2 (decides whether words are English-only), CI-3 (decides how the spec reaches the model). CI-4 and CI-5 can be resolved after implementation starts, but CI-4 changes the observation list in 7.3.

## 12. Differences and approval

Nothing in this section is approved. A difference becomes approved only when the orchestrator records it.

### 12.1 Source differences (proposals)

| ID | Source behaviour | Keel proposal | Why | Cases affected |
| --- | --- | --- | --- | --- |
| SD-1 | `withChannelValue` applies no validation or clamping | Value must be finite; clamp to the channel range; wrap hue like parsing does | The source can build `rgb(999, ...)` whose hex output is garbage. The controls clamp for themselves, so in-range use is unchanged | 105 |
| SD-2 | `rgb(1.5, 2, 3)` keeps fractions, and `toString('hex')` then prints `#1.82...`-style garbage | Keep stored channels; round and clamp when producing `hex`, `hexa` and `toHexInt` | Valid hex output without changing `getChannelValue` | 103 |
| SD-3 | Parser regexes for hsl/hsb are unanchored with an unescaped `.`; they accept `hsl(1x5, ...)` (producing a `NaN` hue) and `xhsb(10,20%,30%)y`; they reject `hsla(.., .5)` and spaces just inside the parentheses; `rgb` takes 3 or more parts and silently ignores extras; numbers accepted by `Number()` include `0x10` | Anchored grammar (4.3), decimal numbers only, any number as alpha clamped to 0..1, whitespace allowed inside parentheses, rgb takes exactly 3 or 4 components | Requirement 005: reject unsupported text deterministically without inventing a colour | 005, 101, 102 |
| SD-4 | `getColorSpaceAxes` accepts duplicate or foreign channels | Throw `ColorError('channel')` | Area's own brief says to reject contradictory configuration | 105 |
| SD-5 | `getColorName` returns plain `white` or `black` for any alpha | Add the transparency phrase when alpha is below 1 | Requirement 003: alpha must not be discarded from the accessible description | 003, 107 |
| SD-6 | A falsy `color` (`0`, `false`) falls back to `#fff0`; a truthy non-string non-Color value is used as a colour and fails later | Only `undefined`, `null` and `''` mean "no colour"; any other non-string non-Color throws `ColorError('type')` | Deterministic rejection | 005 |
| SD-7 | An invalid locale tag makes `Intl` throw `RangeError` | Fall back to `en-US` | A bad `lang` attribute should not break naming | 107, 113 |
| SD-8 | `colorName` and `aria-label` are used if merely truthy, so `"  "` produces `"name,   "` | Whitespace-only counts as empty and surrounding whitespace is trimmed | Clean accessible names | 002 |
| SD-9 | An invalid colour throws during React render | `update` and attribute changes reject the whole snapshot, report `ColorError` through `reportError` and keep the previous state; initial attach throws | Fits the conventions' "reject and leave state unchanged" and the element lifecycle | 005 |
| SD-10 | 34 locales of colour words | en-US only plus `registerColorStrings` (CI-2) | `@internationalized/string` is not a dependency and I may add no file under `src/internal/` except `color.ts` | 107 |
| SD-11 | `Color` is a structural TypeScript interface, so a foreign implementation just works | Add a runtime brand and rebuild foreign structural colours (4.8) | Needed because `instanceof` is unsafe across bundled copies. An extension, not a loss | 106 |
| SD-12 | The brief's markup wraps the image in `<span data-ui-part="swatch">` | The root is the swatch; the only part is the optional `paint` | The brief's markup is illustrative; a wrapper adds a part with no job | 007 |
| SD-13 | Inline `backgroundColor` and `forcedColorAdjust: 'none'` | Appearance excluded; replaced by the CI-1 channels | Shared rules: no appearance work | 111, 112 |
| SD-14 | `id` is always generated and written | Generated only when `aria-labelledby` needs a self reference and the host has no id | Fewer writes to a host-owned attribute | 002, 114 |

### 12.2 Native equivalents, exclusions and deferrals

- **Native equivalents:** `dir`, `hidden`, `inert`, `translate`, `lang`, `aria-describedby`, `aria-details`, `aria-hidden` (the decorative case), all DOM event listeners.
- **Appearance excluded:** background colour, checkerboard, forced-colours handling, any class or style on the swatch.
- **Framework-only, not implemented:** `render`, `slot`, `className` and `style` functions, `ColorSwatchContext`, `ContextValue`, `SlotProps`, `StyleRenderProps`, `DOMRenderProps`, `DOMRenderFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `suppressHydrationWarning`. A later React adapter maps these.
- **Known limitations recorded rather than hidden:** valid `.options` does not revive a `failed` element until CI-5; an ancestor `lang` change needs `refresh()`; a host writing exactly the controller's last `aria-label` is invisible; non-English words wait for CI-2; the "100% transparent" rounding edge for a tiny non-zero alpha is source behaviour.

### 12.3 Approval record

| Item | Authority | State |
| --- | --- | --- |
| This contract | orchestrator | draft revision 0, not frozen |
| CI-1 to CI-11 | orchestrator | open |
| SD-1 to SD-14 | orchestrator | proposed |
| `contract-ready` | orchestrator | not set |

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 2257bb8. These amendments override anything above that conflicts with them.

- **A-1 (CI-1).** Both colour channels are approved: (a) the controller keeps the optional SVG paint part's `fill` attribute equal to the accepted colour's CSS string; (b) the controller writes one inline custom property, `--ui-color-swatch-color`, on the root through `life.style`. Style ownership: selector `[data-ui-root="color-swatch"]`, property `--ui-color-swatch-color` only. No background, gradient, checkerboard or `forced-color-adjust` is written.
- **A-2 (CI-2, SD-10 withdrawn).** Port the source's colour-name strings for every locale at the pinned commit into a new module `packages/design-system/src/internal/color-strings.ts` (added to your allowed paths), with an Apache-2.0 attribution header naming the Adobe source path and commit. `color.ts` imports it statically; `registerColorStrings` remains for hosts that need further locales. Add cases for at least three non-English locales whose names are far from thresholds, and for locale fallback.
- **A-3 (CI-3).** Dependent families import the model from `src/internal/color.ts`. `src/behaviours/color-swatch/index.ts` re-exports the model's public functions and types as part of the colour-swatch behaviour entry; your spec reaches the model through `/build/behaviours/color-swatch.js`.
- **A-4 (CI-4).** Observing `aria-label` and `aria-labelledby` on the root is approved as a narrow exception to conventions section 6.
- **A-5 (CI-5).** Fixed centrally (decision D-025): a failed element retries when corrected `.options` or attributes arrive. Reinstate requirement 115 with cases for both paths.
- **A-6 (CI-6).** SD-1 to SD-9 and SD-11 to SD-14 are recorded as orchestrator-classified compatibility differences, not user-approved deviations.
- **A-7.** CI-7 to CI-11 are approved as written. The colour-model cases live in `color-swatch.spec.js`.
- **A-8.** `suite.consumeBrowserErrors(pattern)` is async (decision D-026); await it.
- **A-9.** Before implementing: delete your untracked draft of this contract, then `git merge --ff-only components/implementation`.
