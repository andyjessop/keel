/**
 * The pure arithmetic of a meter: the value it can show, its percentage and its
 * formatted text. No DOM access, so the rules can be read and tested on their own.
 *
 * Source: react-aria `useProgressBar.ts` (lines 76-117) and react-aria-components
 * `Meter.tsx` (lines 69-77), pinned at aadf9e27. Where the source would write a
 * non-finite number into the DOM (NaN, Infinity), or would expose an inverted range,
 * the rule below replaces it. Each replacement is recorded in the contract.
 */
import { numberFormatter } from '../../internal/locale';

/** The source default for `formatOptions` (`useProgressBar.ts` line 83). */
export const DEFAULT_FORMAT_OPTIONS: Intl.NumberFormatOptions = { style: 'percent' };

export interface MeterInput {
    /** Undefined and NaN both mean "no measurement yet" and read as 0. */
    readonly value: number | undefined;
    readonly minValue: number | undefined;
    readonly maxValue: number | undefined;
    /** The host's text for the value. An empty string is no override, as in the source (`!valueLabel`). */
    readonly valueLabel: string | undefined;
    readonly formatOptions: Intl.NumberFormatOptions | undefined;
}

export interface MeterOutput {
    /** The value after normalisation: finite, and within `minValue` to `maxValue`. */
    readonly value: number;
    /** The minimum after normalisation (0 when the host gave no finite minimum). */
    readonly minValue: number;
    /** The maximum after normalisation. Never below `minValue`. */
    readonly maxValue: number;
    /** The value as a percentage of the range, from 0 to 100 (source render prop `percentage`). */
    readonly percentage: number;
    /** The formatted value text, written as `aria-valuetext`. */
    readonly valueText: string;
}

/**
 * Turn the host's numbers into the values the meter exposes.
 *
 * - A missing or NaN value reads as 0, then is clamped. The source's `value = 0` default
 *   (`useProgressBar.ts` line 78) covers only `undefined`; a NaN would reach the DOM as "NaN".
 *   Infinity clamps to the nearest bound, as the source's `clamp` does (`number.ts` line 17).
 * - A missing or non-finite minimum reads as 0, and a missing or non-finite maximum as 100.
 * - An inverted range (maximum below minimum) collapses to a zero span at the minimum. This
 *   is the rule an HTML `<meter>` applies to its own `max`, so the exposed range and the text
 *   agree. The source instead clamps to the maximum and reports 100%.
 * - A zero span reads 0% (`Meter.tsx` line 77 and `useProgressBar.ts` line 98).
 */
export function derive(input: MeterInput, locale: string): MeterOutput {
    const minValue = Number.isFinite(input.minValue) ? (input.minValue as number) : 0;
    const requestedMax = Number.isFinite(input.maxValue) ? (input.maxValue as number) : 100;
    const maxValue = Math.max(minValue, requestedMax);
    const measured = input.value === undefined || Number.isNaN(input.value) ? 0 : input.value;
    const value = Math.min(Math.max(measured, minValue), maxValue);
    const fraction = fractionOf(value, minValue, maxValue);
    const percentage = fraction * 100;

    const formatOptions = input.formatOptions ?? DEFAULT_FORMAT_OPTIONS;
    // The source formats the fraction for a percent style and the value otherwise (`useProgressBar.ts` line 102).
    const toFormat = formatOptions.style === 'percent' ? fraction : value;
    const valueText = input.valueLabel ? input.valueLabel : numberFormatter(locale, formatOptions).format(toFormat);
    return { value, minValue, maxValue, percentage, valueText };
}

/**
 * The position of `value` in `min` to `max`, from 0 to 1. A span that overflows to Infinity
 * (for example from -1e308 to 1e308) would make the ratio NaN, so both ends are halved first.
 */
function fractionOf(value: number, min: number, max: number): number {
    const span = max - min;
    if (span === 0) return 0;
    if (Number.isFinite(span)) return (value - min) / span;
    return (value / 2 - min / 2) / (max / 2 - min / 2);
}
