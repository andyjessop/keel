# Meter (`ui-meter`)

A meter shows a measurement inside a known range, such as storage used out of a quota. It is not a progress bar: it never shows an operation advancing and it never shows an indeterminate state. The host owns the number; the element shows it.

The native `<meter>` does the work. Its role and its range are native, and its accessible name comes from a `<label for>`, `aria-label` or `aria-labelledby` that the host writes. Keel adds what the native element cannot do: it turns the number into a locale-aware percentage text and exposes that percentage for styling.

```html
<label for="quota">Storage usage</label>
<ui-meter value="35" min-value="0" max-value="100">
  <meter id="quota" data-ui-part="meter"></meter>
</ui-meter>
```

## Attributes

| Attribute | Option | Default | Meaning |
| --- | --- | --- | --- |
| `value` | `value` | 0 | The measured value. Missing or NaN reads as 0. |
| `min-value` | `minValue` | 0 | The smallest value. A non-finite value reads as 0. |
| `max-value` | `maxValue` | 100 | The largest value. A non-finite value reads as 100. |
| `value-label` | `valueLabel` | none | Text that replaces the formatted value. An empty string is no override. |
| `locale` | `locale` | the nearest `lang` | The locale of the value text. |

`formatOptions` (a number format, default `{ style: 'percent' }`) is a structured option, so set it through `.options`, not an attribute.

## What the element writes

On the native `<meter>`, the controller writes the normalised `min`, `max` and `value`, and `aria-valuetext`. On the host it writes `--ui-meter-percentage`, the percentage from 0 to 100 without a unit. Your own fill can read it:

```css
.quota-fill {
  width: calc(var(--ui-meter-percentage) * 1%);
}
```

The controller writes no colour, width or animation. Everything it writes is removed or restored when the element is removed.

## Values that cannot be shown

The DOM never receives NaN or Infinity. A missing or NaN value reads as 0. An infinite value clamps to the nearest bound, which only `.options` can pass, because the attribute text "Infinity" is not a number. An inverted range (maximum below minimum) shows as a zero span at the minimum, with the text 0%. A zero span also shows 0%.

## Reading the state

The element exposes `value`, `minValue`, `maxValue`, `percentage` and `valueText` as getters. Each returns the normalised number or the formatted text, and each is undefined or an empty string until the element is ready. A meter dispatches no events: it has nothing for the user to change.

## What it does not do

- It announces nothing. A value change does not create a live region, because a high-frequency update would be noise.
- It is not focusable and it is not part of a form. The native element does neither.
- It writes no visible text. The host decides what to show around the meter.
- It does not infer a loading, error or complete state from the number. A value of 0 is a measurement, not an unknown state.

## Accessibility

The name must come from the host. With no label, `aria-label` or `aria-labelledby`, the meter has no accessible name. The formatted text is written to `aria-valuetext`. Whether assistive technology announces that text has not yet been checked; it needs a VoiceOver, NVDA or Orca run before the family is called verified.
