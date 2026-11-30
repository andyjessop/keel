# ColorSwatch and the colour model

A colour swatch shows a colour and gives it an accessible name. It is not interactive: it has no value the user can change, no selection, no activation and no form value. A surrounding control (for example a swatch picker item) owns focus and selection.

This page also documents the shared colour value model, `src/internal/color.ts`, which every colour family uses. The model is pure JavaScript with no DOM dependency.

Everything below is exercised by `tests/browser/color-swatch.spec.js` in Chromium, Firefox and WebKit. Examples are taken from that file's fixtures. No Keel stylesheet is involved: the swatch writes no background, gradient or checkerboard. Painting is yours (see "Painting the colour").

## Three ways to use a swatch

### 1. Native markup, no script

If the colour never changes you do not need Keel at all. Write the semantics by hand:

```html
<span role="img" aria-roledescription="color swatch" aria-label="Brand blue">
  <svg width="24" height="24" aria-hidden="true"><rect width="24" height="24" fill="#336699"></rect></svg>
</span>
```

### 2. The `ui-color-swatch` element

```html
<script type="module">import '@keel/design-system/elements/color-swatch';</script>

<ui-color-swatch color="hsl(210, 50%, 40%)" color-name="Brand blue" aria-label="Primary">
  <svg width="24" height="24" aria-hidden="true">
    <rect data-ui-part="paint" width="24" height="24"></rect>
  </svg>
</ui-color-swatch>
```

The element is the swatch. Once attached it carries `role="img"`, `aria-roledescription` ("color swatch"), an `aria-label` made from the colour's name, and `data-ui-ready="true"`.

| Attribute | Option | Meaning |
| --- | --- | --- |
| `color` | `color` | A supported colour string. Absent or empty displays transparent white (`#fff0`), named "transparent". |
| `color-name` | `colorName` | A name that replaces the generated one. Blank counts as absent. |

Structured values go through `.options`, a complete snapshot (omitted fields revert to their defaults):

```js
const swatch = document.querySelector('ui-color-swatch');
swatch.options = { color: parseColor('hsl(0, 100%, 50%)'), colorName: 'Alarm' };
swatch.color.toString('hexa');   // '#FF0000FF'  the accepted colour (read-only)
swatch.cssColor;                 // 'hsla(0, 100%, 50%, 1)'
swatch.resolvedName;             // 'Alarm'
swatch.accessibleLabel;          // 'Alarm'  (the exact aria-label)
```

The four read-only members return `undefined` while the element is not attached. An explicit `.options` field wins over its attribute, and a later attribute change takes over again.

### 3. Direct attachment

```js
import { attachColorSwatch } from '@keel/design-system/behaviours/color-swatch';

const handle = attachColorSwatch(document.querySelector('#swatch'), {
  color: 'hsl(210, 50%, 40%)',
  colorName: 'Brand blue',
});
handle.update({ color: '#336699' });  // complete snapshot: colorName is gone, the generated name returns
handle.refresh();                     // re-read the host's aria-label, aria-labelledby, id and lang
handle.destroy();                     // idempotent; restores what the controller wrote
```

The root can be any connected `HTMLElement`. Attaching twice, attaching to a disconnected root, or giving an invalid colour throws and leaves nothing behind. Direct attachments have no element lifecycle, so call `destroy()` yourself.

## The accessible name

The label is built the way React Aria's `useColorSwatch` builds it:

1. If `colorName` has any non-whitespace text, that is the name. Otherwise, if the colour's alpha is exactly 0 the name is the localised "transparent"; otherwise it is the colour's generated name, such as "vibrant red".
2. The label is the name, then your own `aria-label` after a comma: `"vibrant red, Primary"`.
3. If you supply `aria-labelledby="caption"`, the swatch writes `aria-labelledby="<swatch id> caption"` so the swatch's own label is included before your caption. A host `id` is used if present; otherwise the controller generates `ui-color-swatch-<n>` (unique in the document) only for this purpose.

```html
<span id="cap">Caption</span>
<ui-color-swatch color="#ff0000" aria-labelledby="cap"></ui-color-swatch>
<!-- aria-label="vibrant red"  aria-labelledby="ui-color-swatch-1 cap" -->
```

Alpha is part of the meaning: `rgba(255, 0, 0, 0.5)` reads "vibrant red, 50% transparent" and white or black with alpha say so too ("white, 50% transparent"). `aria-describedby` and `aria-details` are never touched.

`aria-label` and `aria-labelledby` are both your input and the swatch's output. If the attribute no longer holds what the swatch last wrote, the swatch treats it as your new value and recomposes. When the swatch is destroyed (or the element is removed) your latest value is written back, so nothing stale returns and a later edit of yours is never lost.

### Language

Names use the nearest `lang` attribute, then the document's language, then the browser's. Words come from the dictionaries Adobe publishes for 34 locales; numbers and percentages use the engine's own formatting for that language. A change to `lang` on the swatch itself is picked up automatically; a change on an **ancestor** is picked up when you call `refresh()`.

```html
<ui-color-swatch lang="de" color="rgba(255, 0, 0, 0.5)"></ui-color-swatch>
<!-- aria-label="lebhaftes rot, zu 50 % transparent"  aria-roledescription="Farbfeld" -->
```

Colour names collapse every run of whitespace, including a no-break space, to one space.

### Decorative duplicates

To hide a redundant copy, put the native attribute on it: `<ui-color-swatch color="#00ff00" aria-hidden="true">`. The swatch never writes `aria-hidden`, and it adds no tab stop, no focus, no selection and no events either way.

## Painting the colour

The swatch exposes its accepted colour to the host in two ways. Neither paints anything by itself.

- **A custom property.** The root gets the inline custom property `--ui-color-swatch-color` set to the colour's CSS string. This is the only inline style the swatch writes. Your CSS opts in:

  ```css
  ui-color-swatch { display: inline-block; inline-size: 1.5rem; block-size: 1.5rem; background: var(--ui-color-swatch-color); }
  ```

- **An SVG paint part.** A single descendant SVG element marked `data-ui-part="paint"` gets its `fill` attribute kept equal to the colour. It must be an SVG element, and there can be at most one; otherwise the element reports an error and stays `data-ui-ready="false"`. A paint part inside a nested `ui-*` element belongs to that element. The paint part's original `fill` is restored when the swatch is destroyed.

Checkerboards behind transparent colours and forced-colours handling are appearance and stay in your CSS.

## Errors

| Situation | Result |
| --- | --- |
| Invalid `color` when attaching (attribute, `.options` or direct) | Direct: `attachColorSwatch` throws `ColorError`. Element: the error is reported, `data-ui-ready="false"`, and nothing is written to the element. Correcting the `color` attribute or assigning valid `.options` retries the attachment. |
| Invalid `color` on a swatch that is already attached | The update is rejected whole, a `ColorError` is reported (`reportError`), the previous colour and name stay. |
| `color` that is not a string or a Color (`5`, `0`, `false`, `{}`) | Rejected as a type error. Only `undefined`, `null` and `''` mean "no colour". |
| Invalid paint part (HTML element, or two of them) | Direct: throws. Element: reported, unready until fixed. |

The swatch dispatches no events and is not form-associated.

## The colour model

`src/internal/color.ts` is the colour model; the swatch behaviour entry re-exports it, so `import { parseColor } from '@keel/design-system/behaviours/color-swatch'` also works. Colour values are immutable (frozen); every operation returns a new colour.

### Parsing

`parseColor(text)` accepts exactly this grammar and throws `ColorError` (reason `syntax`, or `type` for a non-string) for anything else. `tryParseColor(value)` returns `null` instead of throwing.

| Input | Notes |
| --- | --- |
| `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` | Case-insensitive. Alpha is `byte / 255`. |
| `rgb(r, g, b)` or `rgba(r, g, b, a)` | Either name takes three or four components. Components clamp to 0 to 255, alpha to 0 to 1. |
| `hsl(h, s%, l%)` / `hsla(h, s%, l%, a)` | `hsl` takes three, `hsla` four. Hue wraps (`-30` is 330, `390` is 30; exactly `360` stays 360). Percentages clamp to 0 to 100. |
| `hsb(h, s%, b%)` / `hsba(h, s%, b%, a)` | Same rules (`hsb` is not CSS; Keel parses it). |

Numbers are plain decimals (`-5`, `1.5`, `.5`). Whitespace is allowed inside the parentheses but not around the whole value. **Not supported** (rejected): named colours such as `red`, `transparent`, `currentcolor`, space-separated CSS Color 4 syntax, percent in `rgb()`, exponent or hex numbers, upper-case function names.

```js
parseColor('#336699').toString('hsl');          // 'hsl(210, 50%, 40%)'
parseColor('hsl(210, 50%, 40%)').toString('hex'); // '#336699'
tryParseColor('banana');                         // null
```

### Formats and conversion

`color.toString(format)` with `hex hexa rgb rgba hsl hsla hsb hsba` or `'css'` (the default: `rgba(...)` for rgb colours, `hsla(...)` for hsl and hsb colours). Hex digits are upper case; `hex`, `hexa` and `toHexInt()` round and clamp channels to whole bytes. `color.toFormat(format)` converts to that format's space (rgb, hsl or hsb); alpha is preserved. `#336699` is `hsl(210, 50%, 40%)` and `hsb(210, 66.67%, 60%)`, and rgb round-trips through both exactly (tested on every `{0, 17, ..., 255}` triple and 2000 seeded samples).

### Channels

| Channel | Spaces | min, max, step, pageSize |
| --- | --- | --- |
| `red`, `green`, `blue` | rgb | 0, 255, 1, 17 |
| `hue` | hsl, hsb | 0, 360, 1, 15 |
| `saturation` | hsl, hsb | 0, 100, 1, 10 |
| `lightness` | hsl | 0, 100, 1, 10 |
| `brightness` | hsb | 0, 100, 1, 10 |
| `alpha` | all | 0, 1, 0.01, 0.1 |

`getChannelValue`, `withChannelValue`, `getChannelRange`, `getChannelFormatOptions` and `formatChannelValue` throw `ColorError` (reason `channel`) for a channel the colour's space does not have. `withChannelValue(channel, value)` returns a new colour with one channel changed: the value must be a finite number (reason `value`), is clamped to the range, and hue wraps like parsing. `getColorSpaceAxes({xChannel, yChannel})` returns `{xChannel, yChannel, zChannel}`; a duplicate, `alpha` or foreign channel throws.

`formatChannelValue(channel, locale)` formats with the engine's number formatting (percent channels are divided by 100 first): `210°`, `50%`, and so on, in the locale's own style. `getChannelName(channel, locale)` gives "Hue", "Saturation", ...

### Names, equality and identity

- `color.getColorName(locale)` describes the colour from its perceived lightness, chroma and hue (OKLCH), for example "vibrant red", "dark grayish cyan blue", "very light vibrant green", "gray", "white".
- `color.getHueName(locale)` is the hue word alone ("red"; "gray" for an achromatic colour).
- `getAccessibleColorName(color, locale)` is the swatch rule: "transparent" when alpha is exactly 0, otherwise the generated name.
- `colorsEqual(a, b)` (also `a.equals(b)`): same space and identical channels. `#fff` equals `#ffffff`; `hsl(0, 0%, 100%)` does not equal `#ffffff`.
- `colorIdentity(color)`: the 8-bit `#RRGGBBAA` string, shared across spaces. Use it for de-duplication.
- `normalizeColor(value)`: string to colour; a Keel colour as is; a structurally compatible colour from another library rebuilt in its own space.

A tiny non-zero alpha can read "100% transparent", because the percentage is rounded to a whole number.

### Locales and extra strings

The built-in table (`src/internal/color-strings.ts`) holds the 34 published locales (`ar-AE` to `zh-TW`). A locale tag resolves to an exact match, then the bare language, then the first locale of the same language (`pt` gives `pt-BR`, `zh-HK` gives `zh-CN`), then `en-US`. A missing string falls back to `en-US` key by key, and an invalid tag resolves to `en-US` without throwing. To add or override words:

```js
const remove = registerColorStrings('xx', { vibrant: 'VIBRANTX', red: 'ROUGEX' });
parseColor('#FF0000').getColorName('xx');   // 'VIBRANTX rougex'
remove();                                   // removes exactly this registration
```

Registrations stack and the latest one holding a key wins. The registry is module state and holds no resource.

### Import safety

The model and the behaviour module import without `window`, `document` or `HTMLElement` (tested by importing them inside a module worker in all three engines).

## Differences from React Aria

The swatch and colour model follow Adobe's React Spectrum at commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The differences are recorded as compatibility differences (contract SD-1 to SD-14):

- `withChannelValue` validates, clamps and wraps hue (the source applies no validation).
- Hex output rounds and clamps; stored channel values are untouched.
- The parser is stricter: anchored patterns, decimal numbers only, three or four rgb components, whitespace allowed inside parentheses, any numeric alpha clamped. The source regexes accepted text such as `hsl(1x5, 50%, 40%)` and built a colour with a `NaN` hue.
- Duplicate or foreign colour-space axes throw.
- White and black names carry the transparency phrase.
- A falsy non-empty `color` (`0`, `false`) is a type error, not "no colour".
- An invalid locale tag falls back to en-US.
- Whitespace-only names and labels are ignored.
- An invalid colour on update is reported and ignored; initial attachment throws.
- The root is the swatch (no wrapper part), and the `id` is generated only when `aria-labelledby` needs a self reference.
- The source's inline `backgroundColor` and `forcedColorAdjust` are not written; see "Painting the colour".

## Evidence and limits

The browser suite proves DOM and ARIA behaviour. It does not prove how any screen reader announces the swatch, and it asserts no visual appearance (the swatch is unstyled in the suite). Those are separate manual checks.
