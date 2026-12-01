# Progress bar (`ui-progress-bar`)

A progress bar shows how far an operation has got, or that progress is not known yet. The operation belongs to your application: an upload, a import, a background job. The progress bar only displays the numbers you give it. It does not start, stop, cancel or judge the operation, and it never announces each change, because a number that moves every few hundred milliseconds would be noise for a screen reader user.

The element's indicator is a plain `<div>` that carries `role="progressbar"`. The controller writes the ARIA values on it, and you supply the name, because the source library adds no default name. Keel adds the value text and the percentage, which the host can use for a fill.

```html
<span id="upload-label">Uploading files</span>
<ui-progress-bar value="25" min-value="0" max-value="100">
  <div data-ui-part="progress-bar" aria-labelledby="upload-label"></div>
</ui-progress-bar>
```

The indicator needs JavaScript to get its role and values. Before the element upgrades, the `<div>` has no progress semantics. If that matters for your page, see the decision on native `<progress>` in the family contract.

## Attributes

| Attribute | Option | Default | Meaning |
| --- | --- | --- | --- |
| `value` | `value` | 0 | The current value. Missing or NaN reads as 0. |
| `min-value` | `minValue` | 0 | The smallest value. A non-finite value reads as 0. |
| `max-value` | `maxValue` | 100 | The largest value. A non-finite value reads as 100. |
| `is-indeterminate` | `isIndeterminate` | absent (false) | Presence means progress is not known. The value is kept but not shown. |
| `value-label` | `valueLabel` | none | Text that replaces the formatted value. An empty string is no override. |
| `locale` | `locale` | the nearest `lang` | The locale of the value text. |

`formatOptions` (a number format, default `{ style: 'percent' }`) is a structured option, so set it through `.options`, not an attribute.

## What the element writes

On the indicator part, the controller writes `role="progressbar"`, `aria-valuemin` and `aria-valuemax` always. While the bar is determinate it also writes `aria-valuenow` and `aria-valuetext`. While it is indeterminate, `aria-valuenow` and `aria-valuetext` are removed, so an assistive technology reads it as unknown progress. On the root it writes `--ui-progress-bar-percentage`, the percentage from 0 to 100 without a unit. It is removed while the bar is indeterminate. Your own fill can read it:

```css
.upload-fill {
  width: calc(var(--ui-progress-bar-percentage) * 1%);
}
```

The controller writes no colour, width, animation or `tabindex`. Everything it writes is removed or restored when the element is removed, unless you changed that attribute while the element was attached.

To style the indeterminate state, use the absence of `aria-valuenow`, for example `[data-ui-part="progress-bar"]:not([aria-valuenow])`.

## Values that cannot be shown

The DOM never receives NaN or Infinity. A missing or NaN value reads as 0. An infinite value clamps to the nearest bound, which only `.options` can pass, because the attribute text "Infinity" is not a number. An inverted range (maximum below minimum) shows as a zero span at the minimum, with the text 0%. A zero span also shows 0%.

## Reading the state

The element exposes `value`, `minValue`, `maxValue`, `isIndeterminate`, `percentage` and `valueText` as getters. The value and range are always numbers once the element is ready. The percentage and value text are undefined while the bar is indeterminate. The element dispatches no events, because it has nothing for the user to change.

## What it does not do

- It announces nothing. Announce the start and the end of an operation through your own live region, so the message says what happened.
- It is not focusable and it is not part of a form.
- It writes no visible text. Your page decides what to show around the bar.
- It does not infer that work has finished from a value of 100. The owner of the operation decides that.

## Accessibility

The name must come from the host, with `aria-labelledby` or `aria-label` on the indicator part. Keep the name fixed, and let the value text change. With no name, the indicator has no accessible name. Whether assistive technology announces the value text has not been checked; it needs a VoiceOver, NVDA or Orca run before the family is called verified.
