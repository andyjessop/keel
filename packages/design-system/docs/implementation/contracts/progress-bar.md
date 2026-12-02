# Progress bar family contract

Status: **DRAFT, revision 1, not frozen.** Written by the `progress-bar` worker (attempt `progress-bar-1`). The orchestrator reviews and freezes it. Items under "Decisions" that cite the brief are brief-governed, and they stay open to review.

## 1. Identity

- Tag: `ui-progress-bar`. Owned part: `progress-bar`, a `<div data-ui-part="progress-bar">` that the controller gives `role="progressbar"`.
- Closest integrated family: `meter`. It shares the normalisation rules, the value text, the element shape and the `lang` observation, so the degenerate-range and value-text decisions below are its decisions, cited by number. Value text itself follows `slider` through `meter` (meter D7 to D9). `group` is the model for a read-only element with no events.
- Dependencies: none. Shared capabilities used: K19 (`localeOf`, `numberFormatter` in `src/internal/locale.ts`), K29 (`data-ui-ready` through the element base), plus `controller.ts` (`lifetime`, `owned`) and `machine.ts` (`defineMachine`, `createOwner`). The assignment lists K01, K12, K17, K19 and K29. K01 (native activation and form semantics) and K12 (field naming and validation) do not apply, because the indicator is not activated and not a form control. K17 (announcements) does not apply, because the indicator never announces (decision 16).
- Files: `src/behaviours/progress-bar/model.ts` (pure arithmetic), `src/behaviours/progress-bar/index.ts` (`attachProgressBar`), `src/elements/progress-bar.ts` (`UiProgressBarElement`), `tests/browser/progress-bar.spec.js`, `docs/components/progress-bar.md`.

## 2. Anatomy

The brief's markup uses a native `<progress>`. This family does not use it (decision 1), so the anatomy is:

```html
<span id="upload-label">Uploading files</span>
<ui-progress-bar value="25" min-value="0" max-value="100">
  <div data-ui-part="progress-bar" aria-labelledby="upload-label"></div>
</ui-progress-bar>
```

Plain JavaScript can call `attachProgressBar(root, options)` on any root that holds one `[data-ui-part="progress-bar"]` element. The element is ready (`data-ui-ready="true"`) once that part is present and attached.

## 3. Decisions

Each decision names what Keel does, the source it follows (pinned `aadf9e27`), and either "source" (no difference) or the brief line that governs a difference. Source citations are to `ProgressBar.tsx` (RAC) and `useProgressBar.ts` (the hook), and `useLabel.ts`, `number.ts` and `useNumberFormatter.ts` where cited.

1. **Carrier.** The indicator is an ordinary element that the host supplies. The controller writes `role="progressbar"` on it. The source renders a `div` and sets the role on it (`ProgressBar.tsx` line 107, `useProgressBar.ts` line 113), so this is the source's own carrier. The brief's "prefer native progress" (brief line 15) is not taken, because native `<progress>` cannot express the source's range: its minimum is always 0, so with `minValue` other than 0 it cannot expose `aria-valuemin` or an `aria-valuenow` in the host's units. Native progress does handle indeterminate, by removing `value`, so the minimum is the only real obstacle. The brief allows either form (brief line 57). The controller rejects a native `<progress>` or `<meter>` as the part (decision 19). **Open for the orchestrator** (section 8): the cost is that a page without JavaScript gets no progress semantics.
2. **Defaults.** `value` 0, `minValue` 0, `maxValue` 100, `formatOptions` `{ style: 'percent' }`. Source: `ProgressBar.tsx` line 77 and `useProgressBar.ts` lines 77-85. Source-governed.
3. **Value.** The value is clamped to the range. Source: `ProgressBar.tsx` line 78 and `useProgressBar.ts` line 96, both using `clamp` (`react-stately/src/utils/number.ts` lines 17-20, which is `Math.min(Math.max(value, min), max)`). Difference, brief-governed (brief line 52): a missing or NaN value reads as 0. The source would write `NaN` into `aria-valuenow`, because `clamp` passes NaN through and `value = 0` covers only `undefined`. Infinity clamps to the nearest bound, as in the source. Same rule as meter D2.
4. **Non-finite range.** A non-finite `minValue` reads as 0 and a non-finite `maxValue` as 100. Source: `aria-valuemin` and `aria-valuemax` are written as given (`useProgressBar.ts` lines 110-111). Difference, brief-governed (brief line 52). Same rule as meter D3.
5. **Inverted range.** A maximum below the minimum collapses to a zero span at the minimum, so the exposed minimum and maximum are equal and the text is 0%. Source: the value is clamped to the maximum, and `aria-valuemax` stays below `aria-valuemin` (`useProgressBar.ts` lines 96, 111). Difference, brief-governed (brief line 52). Same rule as meter D4.
6. **Zero span.** A zero span reads 0%. Source: `ProgressBar.tsx` lines 87-88 and `useProgressBar.ts` line 98. Source-governed.
7. **Overflowing span.** A span that overflows to Infinity (for example from -1e308 to 1e308) computes the position from halved ends, so the percentage stays finite. Source: the ratio would be NaN. Difference, brief-governed (brief line 52). Same rule as meter D6.
8. **ARIA range.** `aria-valuemin` and `aria-valuemax` are written in every state, including indeterminate. Source: `useProgressBar.ts` lines 110-111 are unconditional. Source-governed.
9. **Indeterminate.** While `isIndeterminate` is set, `aria-valuenow` and `aria-valuetext` are removed, and `--ui-progress-bar-percentage` is removed. Source: `useProgressBar.ts` lines 109 and 112 give `undefined`, and `ProgressBar.tsx` line 85 leaves `percentage` undefined. The value is still normalised and held, so restoring determinate shows it. The brief forbids a `data-indeterminate` selector (brief line 51); the source's `:not([aria-valuenow])` selector (`ProgressBar.tsx` line 60 doc comment) is what the host uses. Source-governed.
10. **Value text.** While determinate, `aria-valuetext` is the formatted value. For a percent style the fraction is formatted, otherwise the value (`useProgressBar.ts` lines 101-103). `valueLabel` replaces it when non-empty (`!valueLabel`, line 101). An empty string is no override. Source-governed; the type is a string here, not a React node (meter D8).
11. **Locale.** The locale is the `locale` option, else the nearest `lang`, else the document's, else the browser's (K19, `localeOf`). The source uses the I18n provider (`useNumberFormatter.ts` lines 23-25). Keel's K19 rule, as meter D9. A `lang` change on the host or an ancestor is observed through `observedSubtreeAttributes`.
12. **Percentage output.** The source's `percentage` render prop (`ProgressBar.tsx` lines 46-50) is exposed as the owned custom property `--ui-progress-bar-percentage` (unitless, 0 to 100) on the root, and as the element getter `percentage`. Keel writes no width or fill. Brief line 51 and the shared appearance rule, using the one owned custom property that colour-swatch uses. Brief-governed.
13. **Children.** The source's `children` render prop (`ProgressBar.tsx` lines 111-113) is host content. Keel renders no text. Brief-governed: React rendering APIs are deferred (brief line 9).
14. **Name.** The source adds no default accessible name and no localised strings. `useLabel.ts` lines 52-62 only warn in development when there is no label, `aria-label` or `aria-labelledby`, and it writes nothing. There is no `intl` directory for progress bar. Keel adds no name. The host names the indicator with `aria-labelledby` or `aria-label` on the part. Brief line 50 asks for a name that stays fixed while the value label changes, which a host-supplied name does by construction. Difference: the source's `label` prop (`ProgressBar.tsx` lines 80-81, 111, with `useLabel.ts` lines 53-57 writing a generated `aria-labelledby`) is not an option here. The host writes its own visible label and points `aria-labelledby` at it. Measured: `getByRole('progressbar', { name })` matches in all three engines.
15. **No events.** `ProgressBarProps` has no change callbacks (`ProgressBar.tsx` lines 31-44 extend DOM props only). `eventOptions()` returns `{}`. No `UI_EVENTS` name is used. Source-governed.
16. **No announcements.** The source writes no `aria-live` (`useProgressBar.ts` lines 106-116). Brief line 53 says not to add an extra live region for each numeric update. The operation owner keeps its own announcements. Source-governed, with brief support.
17. **State projection.** Only `data-ui-ready` (element base). No `data-ui-activity`, `data-ui-result` or `data-ui-state` token is written, because the bar reports an operation owned elsewhere (brief lines 13, 57-59). Brief-governed.
18. **Focus and form data.** The controller writes no `tabindex`, `aria-disabled` or `name`. The source's `div` has none either (`ProgressBar.tsx` lines 107-110). Source-governed. Tested as a native-behaviour observation (PROGRESS-BAR-001 default case).
19. **Structure.** Exactly one `[data-ui-part="progress-bar"]` element. Zero parts: waiting, silent. Two or more: `ProgressBarStructureError` ("needs exactly one progress-bar part"), reported by the element. A native `<progress>` or `<meter>` as the part: `ProgressBarStructureError` ("must not be a native progress element"). Those elements already carry value semantics that would conflict with the written `role` and values. Keel rule, the same shape as meter D18.
20. **Ownership and restore.** Each owned attribute and the owned property are restored on destroy only if their current value is still the last value the controller wrote (`controller.ts` `attr` and `style`). A host change made while attached is kept (PROGRESS-BAR-009). Shared rule.
21. **Update semantics.** `.options` is a complete snapshot. A later attribute overrides the matching option field. A refused update (a wrong type) leaves the last accepted snapshot in force. Same as meter D20 and the element base.
22. **Refresh.** `refresh()` throws `ProgressBarStructureError` if the part was replaced, because the controller would otherwise write to a detached node. The element reattaches when the part's identity changes. Same as meter D21.
23. **Pending-button composition.** The pending state belongs to `ui-button`, not to this family. This family's obligation (brief line 83) is that a bar beside a pending button keeps its own role, name and value, and that its updates add no live region. Tested with the built `ui-button` module (PROGRESS-BAR-006). The button's own status region is not measured here.

## 4. API mapping

Source members from `ProgressBarProps` (`react-aria` `ProgressBarBaseProps` and `ProgressBarProps`, `useProgressBar.ts` lines 21-60) and the RAC `ProgressBarProps` and render props.

| Source member | Keel option | Attribute | Output or native |
| --- | --- | --- | --- |
| `value` (`useProgressBar.ts` 27) | `value` | `value` | `aria-valuenow`, clamped and NaN-free (decision 3) |
| `minValue` (33) | `minValue` | `min-value` | `aria-valuemin` (decision 4) |
| `maxValue` (39) | `maxValue` | `max-value` | `aria-valuemax` (decisions 4, 5) |
| `isIndeterminate` (`useProgressBar.ts` 57-59) | `isIndeterminate` | `is-indeterminate` (presence) | removes `aria-valuenow`, `aria-valuetext` and the percentage (decision 9) |
| `formatOptions` (47) | `formatOptions` (option only) | none | feeds `aria-valuetext` (decision 10) |
| `valueLabel` (49) | `valueLabel` (string) | `value-label` | feeds `aria-valuetext` (decision 10) |
| `label` (41) | none | none | host names the part (decision 14) |
| `aria-label`, `aria-labelledby` (`AriaLabelingProps`) | none | host attributes on the part | native name (decision 14) |
| `id` and other DOM props | none | host attributes | native host attributes; no appearance written |
| `className`, `style`, `slot` (`ProgressBarProps`) | none | none | host-owned; no appearance written |
| `percentage` render prop (`ProgressBar.tsx` 46-50) | getter `percentage` | none | `--ui-progress-bar-percentage` on the root (decision 12) |
| `valueText` render prop (51-56) | getter `valueText` | none | `aria-valuetext` on the part (decision 10) |
| `isIndeterminate` render prop (57-62) | getter `isIndeterminate` | none | absence of `aria-valuenow` (decision 9) |
| `children` render prop (111-113) | none | none | host content (decision 13) |
| `ProgressBarContext`, `ref` | none (React) | none | element reference |
| role `progressbar` (`useProgressBar.ts` 113) | none | none | written by the controller on the part |
| locale (I18n provider) | `locale` option | `locale` | decision 11 |

## 5. State machine

`attachProgressBar` runs one owner (`progress-bar`) with states `determinate`, `indeterminate` and `stopped`. The owner's event is the accepted option snapshot (`OPTIONS`), the host's locale (`OBSERVE`) or destroy (`DESTROY`). The element base's lifecycle (connect, disconnect, parts) is not restated. Every row below is an executable transition in `machine.ts` terms: the guard is the flag in the snapshot, and the effect is `project`.

| State | Event | Guard | Next state | Effect |
| --- | --- | --- | --- | --- |
| determinate | OPTIONS | `isIndeterminate` false | determinate | Write role, min, max, now, text and percentage (the brief's UPDATE_VALUE) |
| determinate | OPTIONS | `isIndeterminate` true | indeterminate | Remove now, text and percentage; keep min and max (SET_INDETERMINATE) |
| indeterminate | OPTIONS | `isIndeterminate` true | indeterminate | Keep min and max; the held value stays unexposed |
| indeterminate | OPTIONS | `isIndeterminate` false | determinate | Write now, text and percentage again (SET_DETERMINATE) |
| determinate | OBSERVE | always | determinate | Re-derive the text from the host locale (idempotent) |
| indeterminate | OBSERVE | always | indeterminate | Re-read the locale; no text is written |
| determinate, indeterminate | DESTROY | always | stopped | Lifetime destroyed; owned writes restored (DISCONNECT, brief line 70) |
| stopped | OPTIONS, OBSERVE | none | stopped | Ignored |
| any | OPTIONS with a wrong type | `checkOptions` fails | unchanged | TypeError before the machine runs; the element restores the last accepted snapshot |
| (handle) | refresh after the part was replaced | direct attachment, owner alive | unchanged | Throws `ProgressBarStructureError` |

The brief's row "any attached, DISCONNECT, always, detached" is the element's disconnect, which calls the handle's `destroy`. It releases the binding and writes nothing else. It does not affect any operation outside the indicator (PROGRESS-BAR-005).

## 6. Ownership

- Attributes written on the part: `role` (`progressbar`), `aria-valuemin`, `aria-valuemax` (always), `aria-valuenow` and `aria-valuetext` (only while determinate). Each is removed or restored on destroy if its value is unchanged since the write.
- Style written on the root: `--ui-progress-bar-percentage` (only while determinate), restored the same way. The style ownership table in the spec is `[data-ui-root="progress-bar"]` with that one property.
- Written by the lifetime: `data-ui-root="progress-bar"` on the root, removed on destroy. Written by the element base: `data-ui-ready`.
- Never written: `tabindex`, `aria-live`, `aria-label`, `aria-labelledby`, `aria-disabled`, `name`, `id`, any text content, any colour, width, animation or transform.
- Host writes to owned attributes while attached are not reconciled until `refresh()`, except that a host change is kept on destroy (PROGRESS-BAR-009). This is documented and tested.

## 7. Acceptance matrix

File `tests/browser/progress-bar.spec.js`. Each case title begins with its requirement ID. Variants are generated in loops (`PROGRESS-BAR-001` determinate rows, `PROGRESS-BAR-003` normalisation rows, the four-fixture order loop in `PROGRESS-BAR-010`).

**Total per engine: 54.** Measured: Chromium 54 passed, Firefox 54 passed, WebKit 54 passed (Playwright 1.65.1, one worker).

| Requirement | Cases | Covers |
| --- | --- | --- |
| PROGRESS-BAR-001 | 7 | default range, name and tab-stop absence; five determinate rows (minimum, intermediate, maximum, fractional in a unit range, custom range 10 to 20); no default name |
| PROGRESS-BAR-002 | 3 | indeterminate removes now, text and percentage and keeps the range; removing the flag restores the held value; a value change while indeterminate is held and then shown |
| PROGRESS-BAR-003 | 13 | below min, above max, absent, non-numeric, NaN option, +Infinity, -Infinity, zero span, inverted span, NaN min, infinite max, overflowing span at top and in middle (one case each, looped); every row also checks that no `NaN` or `Infinity` appears in any output |
| PROGRESS-BAR-004 | 6 | percent default; decimal format with raw `aria-valuenow`; `locale` attribute; `lang` change refresh; `value-label` keeps the numbers; empty `value-label` is no override |
| PROGRESS-BAR-005 | 3 | removing the host clears the detached part and dispatches no event; destroy does not cancel a host operation; a bar at 100% tears down with no result, activity or state |
| PROGRESS-BAR-006 | 3 | value update: no `ui-*` event and no live region; options replacement and burst: silent; beside a pending `ui-button`: name and value kept, updates add no live region |
| PROGRESS-BAR-007 | 9 | options before attachment; indeterminate option before attachment; late part; complete options replacement; attribute and options precedence; synchronous reconciliation; wrong type refused; duplicate part reported; native `<progress>` part reported |
| PROGRESS-BAR-008 | 4 | fixture replacement; disconnect restores and reconnect reads current values; second controller refused; obsolete handle writes nothing and destroy is idempotent |
| PROGRESS-BAR-009 | 3 | two bars isolated; nested bar isolated; destroy restores only its own writes and keeps a host `aria-valuetext` change |
| PROGRESS-BAR-010 | 3 | four fixtures identical in forward and reverse order; the same fixture three times returns to the released baseline; a determinate fixture after an indeterminate one is not contaminated |

Mutation check (Chromium): removing the NaN rule in `model.ts` failed exactly one case (`PROGRESS-BAR-003` NaN option), with 53 passed. The file was restored byte for byte and rebuilt.

## 8. Differences and evidence gaps

Differences from the source, all recorded above: decision 1 (carrier, a deliberate choice against the brief's native-progress preference), decisions 3, 4, 5, 7 (non-finite and degenerate input, brief-governed), decision 12 (percentage as a custom property), decision 13 (no children), decision 14 (no `label` option; host-supplied name).

**Decision for the orchestrator.** Decision 1 chooses a `div` with `role="progressbar"` over a native `<progress>`. The reason is that a native `<progress>` cannot hold a non-zero minimum. The cost is that the indicator has no progress semantics until the element upgrades. A possible alternative is to use native `<progress>` only when the range is the default 0 to 100 (or `minValue` is 0), and the `div` otherwise. I do not recommend it: the carrier would then change when a host changes its range, which means reattaching the indicator. Keeping one carrier is simpler. Please confirm.

Evidence gaps:

- **`aria-valuetext` exposure is not verified.** The Playwright probes in this repository do not read `aria-valuetext` on a `role="progressbar"` element (the meter found the same in CDP). The suite checks the attribute with `getAttribute`, not what an assistive technology announces.
- **No assistive-technology run.** VoiceOver, NVDA or Orca has not been used. The family is not called verified until one is.
- **Native `<progress>` is not measured.** Decision 1 rests on the source's range semantics, not on a browser measurement of `<progress>`.
- **Pending button.** The `ui-button` pending state and its status region are the button family's behaviour. PROGRESS-BAR-006 checks only that this family adds no live region and keeps its own name and value.
- **Formatting errors are not tested.** An invalid `formatOptions` (for example an unknown style) throws from `Intl` during the transition, and the element restores the last accepted snapshot. The meter has the same gap.
- **Direction is not read.** The indicator reads no `dir`, so right-to-left fills are the host's job through the percentage property.
- **Registration and suite gates are not run here.** The orchestrator runs `check:registration` and `check:suite` after it adds the package exports.

## Orchestrator review (revision 1)

- Decision 1 accepted: one carrier, a `div` with `role="progressbar"`, as the source renders (RAC ProgressBar); native `progress` cannot hold a non-zero minimum.
- Accepted: no default accessible name or localised strings (the source has none at aadf9e27; useLabel only warns), meter's degenerate-range rules (brief line 52), and the brief-governed percentage property and children. The duplicated normalisation stays per family for now; a third value-display family would justify a shared helper.
