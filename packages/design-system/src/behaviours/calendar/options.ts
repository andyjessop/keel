/**
 * Option validation and normalisation (contract 3.1). `normalise` throws
 * `TypeError` before anything is touched; it never reads the DOM.
 */
import type { Calendar as ICalendar, CalendarDate, CalendarIdentifier, DateDuration } from '../../internal/date';
import { coerceDateValue, isDateValue, parseDateValue, type DateValue } from '../../internal/date';
import type {
    CalendarOptions,
    CalendarOverlay,
    CalendarRange,
    FocusChange,
    CalendarSelectionMode,
    DayOfWeekName,
    FocusRequest,
    HeadingFormat,
    MonthPickerFormat,
    PageBehavior,
    SelectionAlignment,
    ValueChange,
    ValueRequest,
    ViewChange,
    WeekdayStyle,
    YearPickerFormat,
} from './types';

const DAYS: readonly DayOfWeekName[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const ALIGNMENTS: readonly SelectionAlignment[] = ['start', 'center', 'end'];
const WEEKDAY_STYLES: readonly WeekdayStyle[] = ['narrow', 'short', 'long'];
const MONTH_FORMATS: readonly MonthPickerFormat[] = ['narrow', 'short', 'long', 'numeric', '2-digit'];
const DURATION_KEYS = ['years', 'months', 'weeks', 'days'] as const;

export interface Normalised {
    readonly selectionMode: CalendarSelectionMode;
    readonly valueControlled: boolean;
    readonly value: readonly DateValue[];
    readonly defaultValue: readonly DateValue[];
    readonly focusControlled: boolean;
    readonly focusedValue: DateValue | undefined;
    readonly defaultFocusedValue: DateValue | null;
    readonly min: DateValue | null;
    readonly max: DateValue | null;
    readonly isDateUnavailable: ((date: CalendarDate) => boolean) | undefined;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly invalid: boolean;
    readonly autoFocus: boolean;
    readonly duration: DateDuration;
    readonly pageBehavior: PageBehavior;
    readonly selectionAlignment: SelectionAlignment;
    readonly firstDayOfWeek: DayOfWeekName | undefined;
    readonly weeksInMonth: number | undefined;
    readonly weekdayStyle: WeekdayStyle;
    readonly createCalendar: ((identifier: CalendarIdentifier) => ICalendar) | undefined;
    readonly locale: string | undefined;
    readonly timeZone: string | undefined;
    readonly headingFormat: HeadingFormat;
    readonly monthPickerFormat: MonthPickerFormat;
    readonly yearPickerFormat: YearPickerFormat;
    readonly visibleYears: number;
    readonly generateParts: boolean;
    readonly externalSelection: boolean;
    readonly overlay: CalendarOverlay | null;
    readonly onFocusChange: ((change: FocusChange) => void) | undefined;
    readonly onValueRequest: ((request: ValueRequest) => boolean | undefined) | undefined;
    readonly onValueChange: ((change: ValueChange) => void) | undefined;
    readonly onFocusRequest: ((request: FocusRequest) => boolean | undefined) | undefined;
    readonly onViewChange: ((change: ViewChange) => void) | undefined;
}

function flag(name: string, value: unknown): boolean {
    if (value !== undefined && typeof value !== 'boolean') throw new TypeError(`Calendar option ${name} must be a boolean`);
    return value === true;
}
function callback<T>(name: string, value: T | undefined): T | undefined {
    if (value !== undefined && typeof value !== 'function') throw new TypeError(`Calendar option ${name} must be a function`);
    return value;
}
function oneOf<T extends string>(name: string, value: unknown, allowed: readonly T[], fallback: T): T {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !allowed.includes(value as T))
        throw new TypeError(`Calendar option ${name} must be one of ${allowed.join(', ')}`);
    return value as T;
}
function positiveInteger(name: string, value: unknown, fallback: number | undefined): number | undefined {
    if (value === undefined) return fallback;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1)
        throw new TypeError(`Calendar option ${name} must be a positive integer`);
    return value;
}

/** One date input: a value object or an ISO string. */
function date(name: string, value: unknown): DateValue {
    if (typeof value === 'string') {
        const parsed = parseDateValue(value);
        if (!parsed) throw new TypeError(`Calendar option ${name} is not an ISO 8601 date: ${value}`);
        return parsed;
    }
    if (isDateValue(value)) return value;
    throw new TypeError(`Calendar option ${name} must be a date value or an ISO date string`);
}
function optionalDate(name: string, value: unknown): DateValue | null {
    if (value === undefined || value === null) return null;
    return date(name, value);
}

function valueList(name: string, mode: CalendarSelectionMode, value: unknown): readonly DateValue[] {
    if (mode === 'multiple') {
        if (!Array.isArray(value)) throw new TypeError(`Calendar option ${name} must be an array in multiple selection mode`);
        return value.map((item) => date(name, item));
    }
    if (value === null) return [];
    if (Array.isArray(value)) throw new TypeError(`Calendar option ${name} must be a single date or null in single selection mode`);
    return [date(name, value)];
}

function checkZone(zone: string): void {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: zone });
    } catch {
        throw new TypeError(`Calendar option timeZone is not an IANA time zone: ${zone}`);
    }
}
function checkLocale(locale: string): void {
    try {
        Intl.getCanonicalLocales(locale);
    } catch {
        throw new TypeError(`Calendar option locale is not a BCP 47 tag: ${locale}`);
    }
    if (!/^[A-Za-z]{2,3}([-_][A-Za-z0-9]+)*$/.test(locale)) throw new TypeError(`Calendar option locale is not a BCP 47 tag: ${locale}`);
}

function duration(value: unknown): DateDuration {
    if (value === undefined) return { months: 1 };
    if (typeof value !== 'object' || value === null || Array.isArray(value))
        throw new TypeError('Calendar option visibleDuration must be an object');
    const keys = Object.keys(value);
    const first = keys[0];
    if (keys.length !== 1 || first === undefined || !(DURATION_KEYS as readonly string[]).includes(first))
        throw new TypeError('Calendar option visibleDuration must have exactly one of years, months, weeks, days');
    const amount = (value as Record<string, unknown>)[first];
    if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 1)
        throw new TypeError(`Calendar option visibleDuration.${first} must be a positive integer`);
    return { [first]: amount } as DateDuration;
}

function formatObject<T extends object>(name: string, value: unknown, keys: readonly string[]): T {
    if (value === undefined) return {} as T;
    if (typeof value !== 'object' || value === null) throw new TypeError(`Calendar option ${name} must be an object`);
    for (const key of Object.keys(value)) if (!keys.includes(key)) throw new TypeError(`Calendar option ${name}.${key} is not supported`);
    return { ...(value as T) };
}

function isoRange(name: string, value: unknown): CalendarRange | null {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'object') throw new TypeError(`Calendar overlay ${name} must be an object or null`);
    const { start, end } = value as { start?: unknown; end?: unknown };
    for (const [key, text] of [['start', start], ['end', end]] as const) {
        if (typeof text !== 'string' || !parseDateValue(text)) throw new TypeError(`Calendar overlay ${name}.${key} must be an ISO date string`);
    }
    return { start: start as string, end: end as string };
}
function isoOrNull(name: string, value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string' || !parseDateValue(value)) throw new TypeError(`Calendar overlay ${name} must be an ISO date string or null`);
    return value;
}
/** Validate an overlay. Throws `TypeError` and touches nothing. */
export function overlayOf(value: unknown): CalendarOverlay | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'object') throw new TypeError('Calendar option overlay must be an object or null');
    const o = value as Record<string, unknown>;
    if (o['isDateUnavailable'] !== undefined && o['isDateUnavailable'] !== null && typeof o['isDateUnavailable'] !== 'function')
        throw new TypeError('Calendar overlay isDateUnavailable must be a function or null');
    const prompt = o['prompt'];
    if (prompt !== undefined && prompt !== null && prompt !== 'start' && prompt !== 'finish')
        throw new TypeError('Calendar overlay prompt must be start, finish or null');
    return {
        highlight: isoRange('highlight', o['highlight']),
        committed: isoRange('committed', o['committed']),
        anchor: isoOrNull('anchor', o['anchor']),
        invalid: o['invalid'] === true,
        invalidRange: isoRange('invalidRange', o['invalidRange']),
        min: isoOrNull('min', o['min']),
        max: isoOrNull('max', o['max']),
        isDateUnavailable: (o['isDateUnavailable'] as CalendarOverlay['isDateUnavailable']) ?? null,
        prompt: (prompt as CalendarOverlay['prompt']) ?? null,
    };
}

/** Validate a complete snapshot and apply defaults. Throws `TypeError` and touches nothing. */
export function normalise(options: CalendarOptions | undefined): Normalised {
    const o = (options ?? {}) as Record<string, unknown>;
    const mode = oneOf<CalendarSelectionMode>('selectionMode', o['selectionMode'], ['single', 'multiple'], 'single');
    const externalSelection = flag('externalSelection', o['externalSelection']);
    if (externalSelection && (o['value'] !== undefined || o['defaultValue'] !== undefined))
        throw new TypeError('Calendar option externalSelection requires value and defaultValue to be undefined');
    if (externalSelection && mode !== 'single') throw new TypeError('Calendar option externalSelection requires selectionMode single');
    const rawValue = o['value'];
    const valueControlled = rawValue !== undefined;
    const value = valueControlled ? valueList('value', mode, rawValue) : [];
    const rawDefault = o['defaultValue'];
    const defaultValue = rawDefault === undefined ? [] : valueList('defaultValue', mode, rawDefault);
    const rawFocused = o['focusedValue'];
    if (rawFocused === null) throw new TypeError('Calendar option focusedValue cannot be null; omit it for an uncontrolled focused date');
    const focusControlled = rawFocused !== undefined;
    const min = optionalDate('minValue', o['minValue']);
    const max = optionalDate('maxValue', o['maxValue']);
    if (min && max && min.compare(max) > 0) throw new TypeError('Calendar option minValue must not be after maxValue');
    const locale = o['locale'];
    if (locale !== undefined) {
        if (typeof locale !== 'string') throw new TypeError('Calendar option locale must be a string');
        checkLocale(locale);
    }
    const timeZone = o['timeZone'];
    if (timeZone !== undefined) {
        if (typeof timeZone !== 'string') throw new TypeError('Calendar option timeZone must be a string');
        checkZone(timeZone);
    }
    const unavailable = callback('isDateUnavailable', o['isDateUnavailable'] as Normalised['isDateUnavailable']);
    const createCalendar = callback('createCalendar', o['createCalendar'] as Normalised['createCalendar']);
    const headingFormat = formatObject<HeadingFormat>('headingFormat', o['headingFormat'], ['day', 'month', 'year', 'era']);
    const yearPickerFormat = formatObject<YearPickerFormat>('yearPickerFormat', o['yearPickerFormat'], ['year', 'era']);
    return {
        selectionMode: mode,
        valueControlled,
        value,
        defaultValue,
        focusControlled,
        focusedValue: focusControlled ? date('focusedValue', rawFocused) : undefined,
        defaultFocusedValue: optionalDate('defaultFocusedValue', o['defaultFocusedValue']),
        min,
        max,
        isDateUnavailable: unavailable,
        disabled: flag('disabled', o['disabled']),
        readOnly: flag('readOnly', o['readOnly']),
        invalid: flag('invalid', o['invalid']),
        autoFocus: flag('autoFocus', o['autoFocus']),
        duration: duration(o['visibleDuration']),
        pageBehavior: oneOf<PageBehavior>('pageBehavior', o['pageBehavior'], ['single', 'visible'], 'visible'),
        selectionAlignment: oneOf('selectionAlignment', o['selectionAlignment'], ALIGNMENTS, 'center'),
        firstDayOfWeek: o['firstDayOfWeek'] === undefined ? undefined : oneOf('firstDayOfWeek', o['firstDayOfWeek'], DAYS, 'sun'),
        weeksInMonth: positiveInteger('weeksInMonth', o['weeksInMonth'], undefined),
        weekdayStyle: oneOf('weekdayStyle', o['weekdayStyle'], WEEKDAY_STYLES, 'narrow'),
        createCalendar,
        locale: locale as string | undefined,
        timeZone: timeZone as string | undefined,
        headingFormat,
        monthPickerFormat: oneOf('monthPickerFormat', o['monthPickerFormat'], MONTH_FORMATS, 'short'),
        yearPickerFormat,
        visibleYears: positiveInteger('visibleYears', o['visibleYears'], 20) as number,
        generateParts: flag('generateParts', o['generateParts']),
        externalSelection,
        overlay: overlayOf(o['overlay']),
        onFocusChange: callback('onFocusChange', o['onFocusChange'] as Normalised['onFocusChange']),
        onValueRequest: callback('onValueRequest', o['onValueRequest'] as Normalised['onValueRequest']),
        onValueChange: callback('onValueChange', o['onValueChange'] as Normalised['onValueChange']),
        onFocusRequest: callback('onFocusRequest', o['onFocusRequest'] as Normalised['onFocusRequest']),
        onViewChange: callback('onViewChange', o['onViewChange'] as Normalised['onViewChange']),
    };
}

export { coerceDateValue };
