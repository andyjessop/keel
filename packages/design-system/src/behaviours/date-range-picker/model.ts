/**
 * Pure date-range rules, ported from react-stately's `useDateRangePickerState.ts` and
 * react-aria's `useDateRangePicker.ts` (pinned aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2).
 * No DOM, no state. The single-date helpers (placeholder time, granularity, combining a
 * date with a time) are the date picker's, reused from `../date-picker/model`.
 */
import { type DateValue, type TimeValue, toCalendarDate } from '../../internal/date';
import { combine, defaultGranularity, hasTime, placeholderTime, type PickerGranularity } from '../date-picker/model';

/** Both ends of an accepted range. Either order is valid input; a reversed range is invalid, not refused. */
export interface RangeValue {
    readonly start: DateValue;
    readonly end: DateValue;
}

/** The two endpoints as they stand, either of which may be empty (source `RangeValue<DateValue | null>`). */
export interface Endpoints {
    readonly start: DateValue | null;
    readonly end: DateValue | null;
}

export const EMPTY_ENDPOINTS: Endpoints = { start: null, end: null };

/** `isCompleteRange` (useDateRangePickerState.ts 394-396): both ends present. */
export function isComplete(endpoints: Endpoints): endpoints is RangeValue {
    return endpoints.start != null && endpoints.end != null;
}

/** Two accepted ranges are the same when both ends have the same ISO text (zone and calendar kept). */
export function sameRange(a: RangeValue | null, b: RangeValue | null): boolean {
    if (!a || !b) return a === b;
    return a.start.toString() === b.start.toString() && a.end.toString() === b.end.toString();
}

/** `getRangeValidationResult` (utils.ts 133): the end is earlier than the start. */
export function isReversed(range: RangeValue): boolean {
    return range.end.compare(range.start) < 0;
}

/**
 * The clock times a range commit uses (useDateRangePickerState.ts 179-182, 198-200, 292-297). An accepted
 * range that already carries a time keeps its own times; otherwise each end takes the placeholder time.
 */
export function timesFor(value: RangeValue | null, placeholder: DateValue | null | undefined): { start: TimeValue; end: TimeValue } {
    const fallback = placeholderTime(placeholder ?? null);
    if (value && 'hour' in value.start) {
        return { start: value.start as unknown as TimeValue, end: value.end as unknown as TimeValue };
    }
    return { start: fallback, end: fallback };
}

/** `commitValue` (useDateRangePickerState.ts 156-166): each end takes its date and its time. */
export function commitRange(dates: { start: DateValue; end: DateValue }, times: { start: TimeValue; end: TimeValue }): RangeValue {
    return { start: combine(dates.start, times.start), end: combine(dates.end, times.end) };
}

/** The granularity for both fields (useDateRangePickerState.ts 141-143): explicit option, else from the value or placeholder. */
export function granularityFor(
    explicit: PickerGranularity | undefined,
    endpoints: Endpoints,
    placeholder: DateValue | null | undefined,
): PickerGranularity {
    return explicit ?? defaultGranularity(endpoints.start ?? endpoints.end ?? placeholder ?? null);
}

export { hasTime, toCalendarDate };

/* ------------------------------------------------------------------ description (formatValue, 303-385) */

const FIELD_KEYS = ['year', 'month', 'day', 'hour', 'minute', 'second'] as const;

/**
 * `getFormatOptions` for the description (utils.ts 184-229): year, long month and day, plus the time
 * fields the granularity shows. The era and leading-zero options are not forwarded (recorded difference).
 */
function formatOptions(granularity: PickerGranularity, zone: string | undefined, hideTimeZone: boolean | undefined, hourCycle: 12 | 24 | undefined): Intl.DateTimeFormatOptions {
    const defaults: Record<(typeof FIELD_KEYS)[number], Intl.DateTimeFormatOptions[keyof Intl.DateTimeFormatOptions]> = {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
    };
    const endIndex = FIELD_KEYS.indexOf(granularity as (typeof FIELD_KEYS)[number]);
    const options: Record<string, unknown> = {};
    FIELD_KEYS.slice(0, endIndex < 0 ? 3 : endIndex + 1).forEach((key) => {
        options[key] = defaults[key];
    });
    if (hourCycle != null) options.hour12 = hourCycle === 12;
    options.timeZone = zone || 'UTC';
    if (hasTime(granularity) && zone && !hideTimeZone) options.timeZoneName = 'short';
    return options as Intl.DateTimeFormatOptions;
}

export interface FormattedRange {
    readonly start: string;
    readonly end: string;
}

/**
 * `formatValue` (useDateRangePickerState.ts 303-385). When both ends share a zone and granularity and differ,
 * the source uses `formatRangeToParts` and splits its output at the last shared literal before the end part,
 * so "March 14 – 20, 2026" becomes start "March 14" and end "20, 2026". Otherwise each end is formatted alone.
 */
export function formatRange(
    locale: string,
    value: RangeValue,
    granularity: PickerGranularity,
    options: { hideTimeZone?: boolean; hourCycle?: 12 | 24 },
): FormattedRange {
    const startZone = 'timeZone' in value.start ? (value.start as unknown as { timeZone: string }).timeZone : undefined;
    const endZone = 'timeZone' in value.end ? (value.end as unknown as { timeZone: string }).timeZone : undefined;
    const startOptions = formatOptions(granularity, startZone, options.hideTimeZone, options.hourCycle);
    const startDate = value.start.toDate(startZone || 'UTC');
    const endDate = value.end.toDate(endZone || 'UTC');
    const startFormatter = new Intl.DateTimeFormat(locale, startOptions);
    if (startZone === endZone && value.start.compare(value.end) !== 0) {
        try {
            const parts = (startFormatter as Intl.DateTimeFormat & {
                formatRangeToParts: (a: Date, b: Date) => { type: string; value: string; source: string }[];
            }).formatRangeToParts(startDate, endDate);
            let separatorIndex = -1;
            for (let i = 0; i < parts.length; i++) {
                const part = parts[i]!;
                if (part.source === 'shared' && part.type === 'literal') separatorIndex = i;
                else if (part.source === 'endRange') break;
            }
            let start = '';
            let end = '';
            parts.forEach((part, i) => {
                if (i < separatorIndex) start += part.value;
                else if (i > separatorIndex) end += part.value;
            });
            return { start, end };
        } catch {
            // Formatting fails when the end precedes the start; the source then formats each end alone.
        }
    }
    const endFormatter = new Intl.DateTimeFormat(locale, formatOptions(granularity, endZone, options.hideTimeZone, options.hourCycle));
    return { start: startFormatter.format(startDate), end: endFormatter.format(endDate) };
}
