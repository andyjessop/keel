/**
 * Range option validation and normalisation (contract 3.1). `normaliseRange`
 * throws `TypeError` before anything is touched; it never reads the DOM. The
 * shared fields are validated by the calendar's own normaliser.
 */
import { type CalendarDate, type DateDuration, type DateValue, isDateValue, parseDateValue } from '../../internal/date';
import { type CalendarOptions, normaliseCalendarOptions } from '../calendar';
import type { CommitBehavior, RangeCalendarOptions, RangeValue } from './types';

const POLICIES: readonly CommitBehavior[] = ['clear', 'reset', 'select'];

export interface RangeNorm {
    readonly valueControlled: boolean;
    readonly value: RangeValue | null;
    readonly defaultValue: RangeValue | null;
    readonly focusControlled: boolean;
    readonly commitBehavior: CommitBehavior;
    readonly allowsNonContiguousRanges: boolean;
    readonly isDateUnavailable: ((date: CalendarDate, anchorDate: CalendarDate | null) => boolean) | undefined;
    readonly min: DateValue | null;
    readonly max: DateValue | null;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly invalid: boolean;
    readonly duration: DateDuration;
    readonly locale: string | undefined;
    readonly timeZone: string | undefined;
    readonly selectionAlignment: boolean;
    readonly createCalendar: CalendarOptions['createCalendar'];
    readonly firstDayOfWeek: CalendarOptions['firstDayOfWeek'];
    readonly onValueRequest: RangeCalendarOptions['onValueRequest'];
    readonly onValueChange: RangeCalendarOptions['onValueChange'];
    readonly onFocusRequest: RangeCalendarOptions['onFocusRequest'];
    readonly onViewChange: RangeCalendarOptions['onViewChange'];
}

export interface Normalised {
    readonly range: RangeNorm;
    /** The shared calendar options of this snapshot, without value, selection or callbacks the range owns. */
    readonly shared: CalendarOptions;
}

function date(name: string, value: unknown): DateValue {
    if (typeof value === 'string') {
        const parsed = parseDateValue(value);
        if (!parsed) throw new TypeError(`Range calendar option ${name} is not an ISO 8601 date: ${value}`);
        return parsed;
    }
    if (isDateValue(value)) return value;
    throw new TypeError(`Range calendar option ${name} must be a date value or an ISO date string`);
}

function rangeOf(name: string, value: unknown): RangeValue | null {
    if (value === null) return null;
    if (typeof value !== 'object' || Array.isArray(value))
        throw new TypeError(`Range calendar option ${name} must be null or an object with start and end`);
    const { start, end } = value as { start?: unknown; end?: unknown };
    if (start === undefined || end === undefined) throw new TypeError(`Range calendar option ${name} needs both start and end`);
    return { start: date(`${name}.start`, start), end: date(`${name}.end`, end) };
}

const OWN = [
    'value',
    'defaultValue',
    'commitBehavior',
    'allowsNonContiguousRanges',
    'isDateUnavailable',
    'onValueRequest',
    'onValueChange',
    'invalid',
] as const;

/** Validate a complete snapshot and apply defaults. Throws `TypeError` and touches nothing. */
export function normaliseRange(options: RangeCalendarOptions | undefined): Normalised {
    const o = (options ?? {}) as Record<string, unknown>;
    for (const forbidden of ['selectionMode', 'externalSelection', 'overlay', 'onFocusChange'])
        if (o[forbidden] !== undefined) throw new TypeError(`Range calendar does not accept the option ${forbidden}`);
    const rawValue = o['value'];
    const valueControlled = rawValue !== undefined;
    const value = valueControlled ? rangeOf('value', rawValue) : null;
    const rawDefault = o['defaultValue'];
    const defaultValue = rawDefault === undefined ? null : rangeOf('defaultValue', rawDefault);
    const policy = o['commitBehavior'];
    if (policy !== undefined && !(typeof policy === 'string' && (POLICIES as readonly string[]).includes(policy)))
        throw new TypeError('Range calendar option commitBehavior must be one of clear, reset, select');
    const contiguous = o['allowsNonContiguousRanges'];
    if (contiguous !== undefined && typeof contiguous !== 'boolean')
        throw new TypeError('Range calendar option allowsNonContiguousRanges must be a boolean');
    const unavailable = o['isDateUnavailable'];
    if (unavailable !== undefined && typeof unavailable !== 'function')
        throw new TypeError('Range calendar option isDateUnavailable must be a function');
    for (const name of ['onValueRequest', 'onValueChange'])
        if (o[name] !== undefined && typeof o[name] !== 'function') throw new TypeError(`Range calendar option ${name} must be a function`);
    const invalid = o['invalid'];
    if (invalid !== undefined && typeof invalid !== 'boolean') throw new TypeError('Range calendar option invalid must be a boolean');
    const shared: Record<string, unknown> = { ...o };
    for (const key of OWN) delete shared[key];
    shared['externalSelection'] = true;
    const cal = normaliseCalendarOptions(shared as CalendarOptions);
    return {
        range: {
            valueControlled,
            value,
            defaultValue,
            focusControlled: cal.focusControlled,
            commitBehavior: (policy as CommitBehavior | undefined) ?? 'select',
            allowsNonContiguousRanges: contiguous === true,
            isDateUnavailable: unavailable as RangeNorm['isDateUnavailable'],
            min: cal.min,
            max: cal.max,
            disabled: cal.disabled,
            readOnly: cal.readOnly,
            invalid: invalid === true,
            duration: cal.duration,
            locale: cal.locale,
            timeZone: cal.timeZone,
            selectionAlignment: o['selectionAlignment'] !== undefined,
            createCalendar: cal.createCalendar,
            firstDayOfWeek: cal.firstDayOfWeek,
            onValueRequest: o['onValueRequest'] as RangeNorm['onValueRequest'],
            onValueChange: o['onValueChange'] as RangeNorm['onValueChange'],
            onFocusRequest: cal.onFocusRequest,
            onViewChange: cal.onViewChange,
        },
        shared: shared as CalendarOptions,
    };
}
