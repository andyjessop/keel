/**
 * Pure date rules of the date picker, ported from react-stately's
 * `useDatePickerState.ts` (pinned aadf9e27). No DOM, no state.
 */
import { Time, toCalendarDate, toCalendarDateTime, type DateValue, type TimeValue } from '../../internal/date';

export type PickerGranularity = 'day' | 'hour' | 'minute' | 'second';

/** `getPlaceholderTime`: the placeholder's own time when it has one, else midnight (utils.ts 231-237). */
export function placeholderTime(placeholder: DateValue | null | undefined): TimeValue {
    if (placeholder && 'hour' in placeholder) return placeholder as TimeValue;
    return new Time();
}

/** `useDefaultProps`: a value with a minute field defaults to minute granularity, otherwise day (utils.ts 291). */
export function defaultGranularity(value: DateValue | null): PickerGranularity {
    return value && 'minute' in value ? 'minute' : 'day';
}

export function hasTime(granularity: PickerGranularity): boolean {
    return granularity !== 'day';
}

/**
 * `commitValue` (useDatePickerState.ts 162-163): a zoned time keeps its zone and takes the date;
 * otherwise the date and the clock time are combined into a date-time.
 */
export function combine(date: DateValue, time: TimeValue): DateValue {
    if ('timeZone' in time) return (time as unknown as { set: (fields: DateValue) => DateValue }).set(toCalendarDate(date));
    return toCalendarDateTime(toCalendarDate(date), time as Time);
}

/** The date part only, for the calendar, which selects dates. */
export function dateOf(value: DateValue | null): DateValue | null {
    return value ? toCalendarDate(value) : null;
}

