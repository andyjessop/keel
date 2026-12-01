# Meter family contract

Status: **DRAFT, revision 1, not frozen.** Written by the `meter` worker (attempt `meter-1`). The orchestrator reviews and freezes it. Items under "Differences" are brief-governed or source-governed as cited, and they stay open to review.

## 1. Identity

- Tag: `ui-meter`. Owned part: `meter` (a native `<meter data-ui-part="meter">`).
- Closest integrated families: `slider` for value text (`locale`, `formatOptions`, `numberFormatter`, `aria-valuetext`); `group` for a static element with no events and no required part.
- Dependencies: none. Shared capabilities used: K19 (`localeOf`, `numberFormatter` in `src/internal/locale.ts`), K29 (`data-ui-ready` through the element base), plus `controller.ts` (`lifetime`, `owned`) and `machine.ts`.
- Files: `src/behaviours/meter/model.ts` (pure arithmetic), `src/behaviours/meter/index.ts` (`attachMeter`), `src/elements/meter.ts` (`UiMeterElement`), `tests/browser/meter.spec.js`.

## 2. Anatomy

The native output is the brief's markup (brief line 23): a native `<meter>` with a `<label for>` naming it. Keel adds the element so that the value text and the percentage are derived from the host's numbers:

```html
<label for="quota">Storage usage</label>
<ui-meter value="35" min-value="0" max-value="100">
  <meter id="quota" data-ui-part="meter"></meter>
</ui-meter>
```

Without JavaScript the native meter still shows its own value and takes its name from the label. Once upgraded, the controller writes the normalised `min`, `max` and `value` on the native part, writes `aria-valuetext`, and writes `--ui-meter-percentage` on the root. Plain JavaScript can also call `attachMeter(root, options)` on any root that holds one `[data-ui-part="meter"]` native meter.

## 3. Decisions

Each decision names what Keel does, the source it follows (pinned aadf9e27), and either the brief line that governs the difference or "source".

D1. The native `<meter>` is the carrier. It supplies the `meter` role and the range semantics. Brief line 23 gives this anatomy, and the brief says to prefer a native meter (the brief's "Owner and component boundary"). Source: `useMeter.ts` lines 34-44 set `role: 'meter'` on a `div`. Difference: no role is written. Brief-governed.

D2. A missing or NaN value reads as 0; the value is then clamped. Infinity clamps to the nearest bound. Source: `useProgressBar.ts` line 78 defaults only `undefined` to 0, and line 96 clamps. A NaN would reach the DOM as "NaN". Brief line 50 forbids NaN or Infinity in the DOM. Brief-governed.

D3. A non-finite minimum reads as 0 and a non-finite maximum as 100. Source: `Meter.tsx` line 69 defaults only `undefined`, so `Infinity` or `NaN` would be written as attribute text. Brief line 50. Brief-governed.

D4. An inverted range (maximum below minimum) collapses to a zero span at the minimum, so value and maximum both equal the minimum and the text is 0%. Source: `number.ts` lines 17-20 clamp to the maximum, and `Meter.tsx` line 77 then reports 100%. Brief line 50 forbids a degenerate range from leaking invalid output. The collapse matches what a native `<meter>` does with its own `max`. Brief-governed.

D5. A zero span reads 0%. Source: `Meter.tsx` line 77 and `useProgressBar.ts` line 98. Source-governed (same result).

D6. A span that overflows to Infinity (for example -1e308 to 1e308) computes the fraction from halved ends, so the percentage stays finite. Source would give NaN. Brief line 50. Brief-governed.

D7. Value text: the default format is `{ style: 'percent' }` (source `useProgressBar.ts` lines 83-85). For a percent style the fraction is formatted, otherwise the value (line 102). The formatter is `numberFormatter(locale, formatOptions)` (`src/internal/locale.ts`), which wraps the same `NumberFormatter` as `useNumberFormatter.ts` line 25. Source-governed.

D8. `valueLabel` is a string. An empty string is no override (source `useProgressBar.ts` line 101 uses `!valueLabel`). Difference: string only, not a React node. Source-governed for the empty-string rule; the type is Keel's.

D9. Locale: the `locale` option, else the nearest `lang`, else the document's, else the browser's (`localeOf`). Source uses the I18n provider (`useNumberFormatter.ts` line 24). Keel's K19 rule, as in slider contract section 4.4. A `lang` on the host is observed. A `lang` change on an ancestor needs `refresh()`.

D10. The controller writes `min`, `max`, `value` and `aria-valuetext` on the native part. It does not write `aria-valuenow`, `aria-valuemin` or `aria-valuemax`, because the native meter exposes its own `value`, `min` and `max`. Source writes the three ARIA attributes at `useProgressBar.ts` lines 109-111. Brief-governed carrier change, with the same normalised numbers. Brief line 23.

D11. `aria-valuetext` is `valueText`, always set (`useProgressBar.ts` line 112). There is no indeterminate mode: the source's `isIndeterminate` belongs to `ProgressBarProps` (`useProgressBar.ts` lines 55-59), not to `ProgressBarBaseProps`, which `MeterProps` uses (`useMeter.ts` line 20). An absent value is 0, not an unknown state (brief section "Behaviour", and METER-005).

D12. Percentage: the source render prop `percentage` (`Meter.tsx` lines 46-50) is exposed as the custom property `--ui-meter-percentage` (unitless, 0 to 100) on the root, and as the element getter `percentage`. Keel writes no width or fill. The host draws the fill with `calc(var(--ui-meter-percentage) * 1%)`. The orchestrator's style rule for functional data (one owned custom property, as colour-swatch). Brief line 23 and the shared appearance rule.

D13. The source's `children` render prop (`Meter.tsx` lines 90-98) is host content. Keel renders no text; the host writes any visible text. Difference, brief-governed.

D14. Name: the source adds no default accessible name and no localised strings. `useLabel.ts` lines 41-51 only warn in development when there is no label, `aria-label` or `aria-labelledby`. No `intl` directory exists for meter, and the slice's `unresolvedBuildGlobs` lists none. Keel adds no name. The host names the native meter with `<label for>` (labelable element), `aria-label` or `aria-labelledby`. The source's `Label` slot (`Meter.tsx` lines 73-74) writes `aria-labelledby`; the native `<label for>` gives the same name without that attribute. Measured: `getByRole('meter', { name })` matches in all three engines.

D15. No state projection beyond `data-ui-ready` (element base). No `data-ui-activity`, `data-ui-result` or `data-ui-state` token is written, because the meter is a measurement, not an operation (brief section "Public state projections"; audit ProgressBar/Meter chapter). Source: none.

D16. No events. The source's `MeterProps` has no change callbacks (`Meter.tsx` lines 31-44 extend DOM attributes only). `eventOptions()` returns `{}`. No `UI_EVENTS` name is used.

D17. Non-finite numbers from attributes: the element reads attribute text with `Number()` and drops non-finite results (`base.ts` `parseAttribute`, lines 140-148). `value="Infinity"` therefore reads as absent (0). Only `.options` can pass Infinity, which then clamps by D2. Shared element rule, not a meter decision.

D18. Structure: exactly one native `<meter data-ui-part="meter">` is required. Zero parts: waiting, silent. A second part, or a non-meter element, throws `MeterStructureError`, which the element reports; `data-ui-ready` stays false. Same shape as slider's structure rule.

D19. Ownership and restore: the lifetime restores each owned attribute and style only if its current value is still the last value written (`controller.ts` lines 223-231 for attributes). A host change made while attached is therefore kept on destroy (METER-009).

D20. Update semantics follow the element base: `.options` is a complete snapshot; a later attribute overrides the matching option field (`base.ts` `#compose`, line 267 onward); a refused update restores the last accepted snapshot (`base.ts` `UPDATE_FAILED`, line 100).

D21. Refresh: `refresh()` on a direct attachment throws if the native part was replaced (it would otherwise write to a detached node). The element reattaches when the part's identity changes.

D22. Focus, forms and navigation: the native meter is not focusable and not form-associated; the controller writes no `tabindex`, `role`, `aria-disabled` or `name`. Source: not applicable (`div`, no focus). Native behaviour, measured (METER-006).

## 4. API mapping

| Source member (`MeterProps`, `ProgressBarBaseProps`) | Keel option or element member | Attribute | Output or native |
| --- | --- | --- | --- |
| `value` (`useProgressBar.ts` 27) | `value` (option) | `value` | native part `value` attribute (normalised, D2) |
| `minValue` (33) | `minValue` | `min-value` | native part `min` (D3) |
| `maxValue` (39) | `maxValue` | `max-value` | native part `max` (D3, D4) |
| `formatOptions` (47) | `formatOptions` (option only) | none | feeds `aria-valuetext` (D7) |
| `valueLabel` (49) | `valueLabel` (string) | `value-label` | feeds `aria-valuetext` (D8) |
| `label` (41) | none | none | native `<label for>` on the host (D14) |
| `aria-label`, `aria-labelledby` (`AriaLabelingProps`) | none | host attributes on the native part | native |
| `percentage` render prop (`Meter.tsx` 46-50) | getter `percentage` | none | `--ui-meter-percentage` on root (D12) |
| `valueText` render prop (`Meter.tsx` 51-56) | getter `valueText` | none | `aria-valuetext` on native part (D11) |
| `children` render prop (`Meter.tsx` 90-98) | none | none | host content (D13) |
| `className`, `style`, `slot`, DOM props | none | none | native host attributes; no appearance written |
| `isIndeterminate` | not present in `MeterProps` | none | D11 |
| `MeterContext`, `ref` | none (React) | none | element reference |
| locale (I18n provider) | `locale` option | `locale` | D9 |

## 5. State machine

`attachMeter` runs one owner (`meter`) with states `ready` and `stopped`. The element's lifecycle is owned by `base.ts` and is not restated here.

| State | Event | Guard | Next state | Effect |
| --- | --- | --- | --- | --- |
| ready | OPTIONS (complete snapshot, host locale) | options pass `checkOptions` | ready | derive output, project it on the native part and root |
| ready | OPTIONS | `formatOptions` invalid for `Intl` | ready (transition throws) | error to the caller; `base.ts` restores the accepted snapshot |
| ready | OBSERVE (host locale re-read) | always | ready | re-derive and re-project (idempotent) |
| ready | DESTROY | always | stopped | lifetime destroyed; owned writes restored (D19) |
| stopped | OPTIONS, OBSERVE | none | stopped | ignored |
| (handle) | refresh after the part was replaced | direct attachment only | (no transition) | throws `MeterStructureError` |

## 6. Ownership

- Attributes written on the native part: `min`, `max`, `value`, `aria-valuetext`. Each is restored on destroy if unchanged since the write (controller `attr`, D19).
- Style written on the root: `--ui-meter-percentage`, restored the same way. Style ownership table in the spec: `[data-ui-root="meter"]` with that property only.
- Attribute written on the root by the lifetime: `data-ui-root="meter"`, removed on destroy. The element base writes `data-ui-ready`.
- Never written: `role`, `tabindex`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-live`, `name`, `id`, any text content, any colour or geometry.
- Host writes to the owned attributes while attached are not reconciled until `refresh()`. This is documented, not tested.

## 7. Acceptance matrix

File `tests/browser/meter.spec.js`. Each case title begins with its requirement ID. Variants are generated in loops (METER-002 has one case per row). Total per engine: **50**. Run in Chromium, Firefox and WebKit: 50 passed in each.

| Requirement | Cases | Covers |
| --- | --- | --- |
| METER-001 | 4 | default, custom and fractional ranges (min, max, value, label name); no default name |
| METER-002 | 13 | below min, above max, absent, non-numeric attribute, NaN, +/-Infinity, zero span, inverted span, NaN min, infinite max, two overflow spans |
| METER-003 | 6 | percent default, decimal format, `locale`, `lang` change refresh, `value-label`, empty `value-label` |
| METER-004 | 3 | attribute update, options update and a burst of updates: no `ui-*` event, no live region |
| METER-005 | 3 | absent value, host `low`/`high`/`optimum` kept, full value: no activity, result or state |
| METER-006 | 3 | Tab skips the meter; not in FormData and not in `form.elements`; no `tabindex` or `role` written |
| METER-007 | 8 | options before attach, late part, options replacement, attribute precedence, synchronous reconciliation, refused wrong type, duplicate part and non-meter part reported |
| METER-008 | 4 | fixture replacement, disconnect and reconnect, duplicate attachment refused, obsolete direct handle |
| METER-009 | 3 | two meters isolated; nested meter isolated; destroy keeps a host change |
| METER-010 | 3 | forward and reverse order identical; repeated fixture returns to baseline; no contamination after a zero-span fixture |

Mutation checks (Chromium): removing the NaN rule failed 1 case (METER-002 NaN option); removing the `lang` observation failed 1 case (METER-003 `lang` refresh). Both files were restored byte-for-byte and rebuilt.

## 8. Differences and evidence gaps

Differences: D1, D2, D3, D4, D6, D10, D12, D13 are brief-governed, with the brief lines 23 and 50 cited above. D5, D7, D11, D15, D16 agree with source. D8 and D9 combine source rules with Keel's K19 locale rule.

Measured facts (Playwright 1.65.1, Chromium, Firefox and WebKit, with the native part in a `<label for>` pair):
- The native meter has role `meter` and the name from its label (`getByRole('meter', { name })` matches, `toHaveAccessibleName` passes).
- Tab from before the fixture skips the meter and reaches the next text input.
- The meter is absent from `FormData` and from `form.elements`.

Evidence gaps:
- **aria-valuetext exposure is not verified.** Chromium's CDP `valuetext` was empty for the native meter and for a `div role="meter"` with `aria-valuetext`. A control range input with `aria-valuetext="35 percent"` reported `35`, so the probe does not read `aria-valuetext` at all. Firefox and WebKit have no Playwright API for valuetext. This needs an assistive-technology check (VoiceOver, NVDA or Orca) before the family is called verified.
- No assistive-technology run has been made.
- Spans beyond `Number.MAX_VALUE` are written to the native attributes in exponent form (for example `1e+308`). The tests read them with `Number()`, not through the native meter's own parser.
- A `lang` change on an ancestor is not observed; `refresh()` is needed.
- The meter was not tested with `dir` changes; it reads no direction.


## Orchestrator review (revision 1)

- Accepted as brief-governed (brief lines 23 and 50): the native `meter` carrier, the degenerate-range normalisation with no NaN or Infinity in DOM or text, no ARIA value attributes beside the native ones, and `--ui-meter-percentage`. aria-valuetext exposure needs an assistive-technology check.
