/**
 * Date, calendar and time-zone value model (K20).
 *
 * Keel uses @internationalized/date (Apache-2.0, framework-independent) for
 * calendar systems, time zones and arithmetic. Values cross the DOM boundary
 * as ISO 8601 strings, which are also the submitted form encoding:
 *
 *   date        2026-03-14                      CalendarDate
 *   date-time   2026-03-14T09:30[:00[.000]]     CalendarDateTime
 *   zoned       2026-03-14T09:30:00+00:00[Europe/London]   ZonedDateTime
 *   time        09:30[:00]                      Time
 *
 * `.options` may carry either the ISO string or the value object; events
 * report both (`value` object and `iso` string) as each family contract states.
 */
import {
    CalendarDate,
    CalendarDateTime,
    type DateValue,
    parseDate,
    parseDateTime,
    parseTime,
    parseZonedDateTime,
    Time,
    ZonedDateTime,
} from '@internationalized/date';

export * from '@internationalized/date';

export type Granularity = 'day' | 'hour' | 'minute' | 'second';
export type TimeValue = Time | CalendarDateTime | ZonedDateTime;

/** Parse an ISO date, date-time or zoned date-time string. Returns null for empty or invalid text. */
export function parseDateValue(text: string | null | undefined): DateValue | null {
    if (!text) return null;
    try {
        if (text.includes('[')) return parseZonedDateTime(text);
        if (text.includes('T')) return parseDateTime(text);
        return parseDate(text);
    } catch {
        return null;
    }
}

/** Parse an ISO time string. Returns null for empty or invalid text. */
export function parseTimeValue(text: string | null | undefined): Time | null {
    if (!text) return null;
    try {
        return parseTime(text);
    } catch {
        return null;
    }
}

/** Accept a value object or an ISO string from options. */
export function coerceDateValue(value: DateValue | string | null | undefined): DateValue | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value === 'string') return parseDateValue(value);
    return value;
}

export function isDateValue(value: unknown): value is DateValue {
    return value instanceof CalendarDate || value instanceof CalendarDateTime || value instanceof ZonedDateTime;
}

/** ISO serialisation used for attributes, events and form submission. Empty string for null. */
export function toIso(value: DateValue | Time | null | undefined): string {
    return value ? value.toString() : '';
}
