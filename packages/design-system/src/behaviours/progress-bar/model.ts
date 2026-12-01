/**
 * The pure arithmetic of a progress bar: the values it can show, its percentage and
 * its formatted text, or none of these while it is indeterminate. No DOM access, so
 * the rules can be read and tested on their own.
 *
 * Source: react-aria `useProgressBar.ts` (lines 77-117) and react-aria-components
 * `ProgressBar.tsx` (lines 76-102), pinned at aadf9e27. Where the source would write
 * a non-finite number into the DOM (NaN, Infinity), or would expose an inverted range,
 * the rule below replaces it. Each replacement is recorded in the contract.
 */
import { numberFormatter } from '../../internal/locale';

/** The source default for `formatOptions` (`useProgressBar.ts` lines 83-85). */
export const DEFAULT_FORMAT_OPTIONS: Intl.NumberFormatOptions = { style: 'percent' };

export interface ProgressBarInput {
    /** Undefined and NaN both mean "no measurement yet" and read as 0. */
    readonly value: number | undefined;
    readonly minValue: number | undefined;
    readonly maxValue: number | undefined;
    readonly isIndeterminate: boolean;
    /** The host's text for the value. An empty string is no override, as in the source (`!valueLabel`). */
    readonly valueLabel: string | undefined;
    readonly formatOptions: Intl.NumberFormatOptions | undefined;
}

export interface ProgressBarOutput {
    /** The value after normalisation: finite, and within `minValue` to `maxValue`. Kept while indeterminate, but not exposed. */
    readonly value: number;
    /** The minimum after normalisation (0 when the host gave no finite minimum). */
    readonly minValue: number;
    /** The maximum after normalisation. Never below `minValue`. */
    readonly maxValue: number;
    readonly isIndeterminate: boolean;
    /** The value as a percentage of the range, from 0 to 100. Undefined while indeterminate (source `percentage`, `ProgressBar.tsx` line 85). */
    readonly percentage: number | undefined;
    /** The formatted value text, written as `aria-valuetext`. Undefined while indeterminate (`useProgressBar.ts` line 112). */
    readonly valueText: string | undefined;
}

/**
 * Turn the host's numbers into the values the progress bar exposes.
 *
 * - A missing or NaN value reads as 0, then is clamped. The source's `value = 0` default
 *   (`ProgressBar.tsx` line 77) covers only `undefined`; a NaN would reach the DOM as "NaN".
 *   Infinity clamps to the nearest bound, as the source's `clamp` does (`number.ts` lines 17-20).
 * - A missing or non-finite minimum reads as 0, and a missing or non-finite maximum as 100.
 * - An inverted range (maximum below minimum) collapses to a zero span at the minimum, which is
 *   the rule an HTML `<meter>` applies to its own `max`. The source clamps to the maximum instead.
 * - A zero span reads 0% (`ProgressBar.tsx` line 88 and `useProgressBar.ts` line 98).
 * - While indeterminate, the value is still normalised but no value, text or percentage is exposed.
 */
export function derive(input: ProgressBarInput, locale: string): ProgressBarOutput {
    const minValue = Number.isFinite(input.minValue) ? (input.minValue as number) : 0;
    const requestedMax = Number.isFinite(input.maxValue) ? (input.maxValue as number) : 100;
    const maxValue = Math.max(minValue, requestedMax);
    const measured = input.value === undefined || Number.isNaN(input.value) ? 0 : input.value;
    const value = Math.min(Math.max(measured, minValue), maxValue);
    if (input.isIndeterminate) {
        return { value, minValue, maxValue, isIndeterminate: true, percentage: undefined, valueText: undefined };
    }
    const fraction = ratioOf(value, minValue, maxValue);
    const formatOptions = input.formatOptions ?? DEFAULT_FORMAT_OPTIONS;
    // The source formats the fraction for a percent style and the value otherwise (`useProgressBar.ts` line 102).
    const toFormat = formatOptions.style === 'percent' ? fraction : value;
    const valueText = input.valueLabel ? input.valueLabel : numberFormatter(locale, formatOptions).format(toFormat);
    return { value, minValue, maxValue, isIndeterminate: false, percentage: fraction * 100, valueText };
}

/**
 * The position of `value` in `min` to `max`, from 0 to 1. A span that overflows to Infinity
 * (for example from -1e308 to 1e308) would make the ratio NaN, so both ends are halved first.
 * The shared `fraction` helper in `locale.ts` clamps and cannot take that path, so it is not reused.
 */
function ratioOf(value: number, min: number, max: number): number {
    const span = max - min;
    if (span === 0) return 0;
    if (Number.isFinite(span)) return (value - min) / span;
    return (value / 2 - min / 2) / (max / 2 - min / 2);
}
