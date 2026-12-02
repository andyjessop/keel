/**
 * The date field's segment model: the partial-date buffer, segment arithmetic,
 * placeholders and the segment view. Framework-independent and free of DOM
 * access, so the controller, the renderer and later families (date picker,
 * date range picker, time field) can share it.
 *
 * Ported from the pinned React Spectrum sources at aadf9e27:
 *   useDateFieldState.ts (setValue, confirmPlaceholder, clearSegment, processSegments),
 *   IncompleteDate.ts (set, clear, cycle, validate, toValue, getSegmentLimits),
 *   utils.ts (getFormatOptions, createPlaceholderDate, useDefaultProps, convertValue),
 *   placeholders.ts (year, month and day placeholders).
 *
 * Copyright 2020 Adobe. All rights reserved. Licensed under the Apache License,
 * Version 2.0; see strings.ts for the attribution and the changes made.
 */
import {
    type Calendar,
    type CalendarIdentifier,
    createCalendar as createCalendarOf,
    CalendarDate,
    CalendarDateTime,
    DateFormatter,
    type DateValue,
    GregorianCalendar,
    getLocalTimeZone,
    now,
    toCalendar,
    toCalendarDate,
    toCalendarDateTime,
    ZonedDateTime,
} from '../../internal/date';
import { numberFormatter } from '../../internal/locale';
import { datePlaceholder, dateString } from './strings';

export type { DateValue };
export type Granularity = 'day' | 'hour' | 'minute' | 'second';
export type SegmentType = 'era' | 'year' | 'month' | 'day' | 'dayPeriod' | 'hour' | 'minute' | 'second' | 'timeZoneName' | 'literal';
export type EditableType = 'era' | 'year' | 'month' | 'day' | 'dayPeriod' | 'hour' | 'minute' | 'second';
export type HourCycle = 'h11' | 'h12' | 'h23' | 'h24';

const EDITABLE: Readonly<Record<string, true>> = { year: true, month: true, day: true, hour: true, minute: true, second: true, dayPeriod: true, era: true };
const PAGE_STEP: Readonly<Record<string, number>> = { year: 5, month: 2, day: 7, hour: 2, minute: 15, second: 15 };
const TYPE_MAPPING: Readonly<Record<string, SegmentType>> = {
    dayperiod: 'dayPeriod',
    relatedYear: 'year',
    yearName: 'literal',
    unknown: 'literal',
};
const DEFAULT_FIELD_OPTIONS: Readonly<Record<string, string>> = { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' };
const TWO_DIGIT_FIELD_OPTIONS: Readonly<Record<string, string>> = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' };
const LRI = '⁦';
const PDI = '⁩';

/** One value of a time zone or calendar field. Kept as the source's shape. */
export type Limits = { value: number | null; minValue: number; maxValue: number };

/* ----------------------------------------------------------------------------
 * IncompleteDate (IncompleteDate.ts)
 * ------------------------------------------------------------------------- */

export class IncompleteDate {
    calendar: Calendar;
    era: string | null;
    year: number | null;
    month: number | null;
    day: number | null;
    hour: number | null;
    hourCycle: HourCycle;
    dayPeriod: number | null;
    minute: number | null;
    second: number | null;
    millisecond: number | null;
    offset: number | null;

    constructor(calendar: Calendar, hourCycle: HourCycle, value?: DateValue | null) {
        const dateValue = (value ?? null) as Partial<CalendarDate & CalendarDateTime & ZonedDateTime> | null;
        this.calendar = calendar;
        this.era = dateValue?.era ?? null;
        this.year = dateValue?.year ?? null;
        this.month = dateValue?.month ?? null;
        this.day = dateValue?.day ?? null;
        this.hour = dateValue?.hour ?? null;
        this.hourCycle = hourCycle;
        this.dayPeriod = null;
        this.minute = dateValue?.minute ?? null;
        this.second = dateValue?.second ?? null;
        this.millisecond = dateValue?.millisecond ?? null;
        this.offset = dateValue && 'offset' in dateValue ? ((dateValue as unknown as ZonedDateTime).offset ?? null) : null;
        if (this.hour != null) {
            const [dayPeriod, hour] = toHourCycle(this.hour, hourCycle);
            this.dayPeriod = dayPeriod;
            this.hour = hour;
        }
    }

    copy(): IncompleteDate {
        const result = new IncompleteDate(this.calendar, this.hourCycle);
        result.era = this.era;
        result.year = this.year;
        result.month = this.month;
        result.day = this.day;
        result.hour = this.hour;
        result.dayPeriod = this.dayPeriod;
        result.minute = this.minute;
        result.second = this.second;
        result.millisecond = this.millisecond;
        result.offset = this.offset;
        return result;
    }

    /** Every listed segment has a value. */
    isComplete(segments: readonly string[]): boolean {
        return segments.every((segment) => this.field(segment) != null);
    }

    /** The given date matches this buffer for every listed segment. */
    validate(dt: DateValue, segments: readonly string[]): boolean {
        return segments.every((segment) => {
            if ((segment === 'hour' || segment === 'dayPeriod') && 'hour' in dt) {
                const [dayPeriod, hour] = toHourCycle(dt.hour, this.hourCycle);
                return this.dayPeriod === dayPeriod && this.hour === hour;
            }
            return this.field(segment) === (dt as unknown as Record<string, unknown>)[segment];
        });
    }

    /** Every listed segment is empty. */
    isCleared(segments: readonly string[]): boolean {
        return segments.every((segment) => this.field(segment) === null);
    }

    set(field: EditableType, value: number | string, placeholder: DateValue): IncompleteDate {
        const result = this.copy();
        result.assign(field, value);
        if (field === 'hour' && result.dayPeriod == null && 'hour' in placeholder) {
            result.dayPeriod = toHourCycle(placeholder.hour, this.hourCycle)[0];
        }
        if (field === 'year' && result.era == null) {
            result.era = placeholder.era;
        }
        if (field !== 'second') result.offset = null;
        return result;
    }

    clear(field: EditableType): IncompleteDate {
        const result = this.copy();
        result.assign(field, null);
        if (field === 'year') result.era = null;
        result.offset = null;
        return result;
    }

    /** Increment or decrement; an unset field takes the placeholder's value first (source `cycle`). */
    cycle(field: EditableType, amount: number, placeholder: DateValue, displaySegments: readonly string[]): IncompleteDate {
        const res = this.copy();
        if (res.field(field) == null && field !== 'dayPeriod' && field !== 'era') {
            if (field === 'hour' && 'hour' in placeholder) {
                const [dayPeriod, hour] = toHourCycle(placeholder.hour, this.hourCycle);
                res.dayPeriod = dayPeriod;
                res.hour = hour;
            } else {
                res.assign(field, (placeholder as unknown as Record<string, number | string>)[field] ?? null);
            }
            if (field === 'year' && res.era == null) res.era = placeholder.era;
            return res;
        }
        switch (field) {
            case 'era': {
                const eras = this.calendar.getEras();
                let index = eras.indexOf(res.era ?? '');
                index = cycleValue(index, amount, 0, eras.length - 1);
                res.era = eras[index] ?? null;
                break;
            }
            case 'year': {
                let date = new CalendarDate(this.calendar, this.era ?? placeholder.era, this.year ?? placeholder.year, this.month ?? 1, this.day ?? 1);
                date = date.cycle('year', amount, { round: true });
                res.era = date.era;
                res.year = date.year;
                break;
            }
            case 'month':
                res.month = cycleValue(res.month ?? 1, amount, 1, this.calendar.getMaximumMonthsInYear());
                break;
            case 'day':
                res.day = cycleValue(res.day ?? 1, amount, 1, this.calendar.getMaximumDaysInMonth());
                break;
            case 'hour': {
                const hasDateSegments = displaySegments.some((s) => s === 'year' || s === 'month' || s === 'day');
                if ('timeZone' in placeholder && (!hasDateSegments || (res.year != null && res.month != null && res.day != null))) {
                    let date = this.toValue(placeholder) as ZonedDateTime;
                    date = date.cycle('hour', amount, { hourCycle: this.hourCycle === 'h12' ? 12 : 24, round: false });
                    const [dayPeriod, adjustedHour] = toHourCycle(date.hour, this.hourCycle);
                    res.hour = adjustedHour;
                    res.dayPeriod = dayPeriod;
                    res.offset = date.offset;
                } else {
                    const limits = this.getSegmentLimits('hour')!;
                    res.hour = cycleValue(res.hour ?? 0, amount, limits.minValue, limits.maxValue);
                    if (res.dayPeriod == null && 'hour' in placeholder) res.dayPeriod = toHourCycle(placeholder.hour, this.hourCycle)[0];
                }
                break;
            }
            case 'dayPeriod':
                res.dayPeriod = cycleValue(res.dayPeriod ?? 0, amount, 0, 1);
                break;
            case 'minute':
                res.minute = cycleValue(res.minute ?? 0, amount, 0, 59, true);
                break;
            case 'second':
                res.second = cycleValue(res.second ?? 0, amount, 0, 59, true);
                break;
        }
        return res;
    }

    /** A full value, with unset fields taken from `value`. */
    toValue(value: DateValue): DateValue {
        if ('hour' in value) {
            let hour: number | null = this.hour;
            if (hour != null) hour = fromHourCycle(hour, this.dayPeriod ?? 0, this.hourCycle);
            else if (this.hourCycle === 'h12' || this.hourCycle === 'h11') hour = this.dayPeriod === 1 ? 12 : 0;
            let res = value.set({
                era: this.era ?? value.era,
                year: this.year ?? value.year,
                month: this.month ?? value.month,
                day: this.day ?? value.day,
                hour: hour ?? value.hour,
                minute: this.minute ?? value.minute,
                second: this.second ?? value.second,
                millisecond: this.millisecond ?? value.millisecond,
            } as never);
            if ('offset' in res && this.offset != null && res.offset !== this.offset) {
                res = res.add({ milliseconds: res.offset - this.offset });
            }
            return res;
        }
        return value.set({
            era: this.era ?? value.era,
            year: this.year ?? value.year,
            month: this.month ?? value.month,
            day: this.day ?? value.day,
        } as never);
    }

    getSegmentLimits(type: string): Limits | undefined {
        switch (type) {
            case 'era': {
                const eras = this.calendar.getEras();
                return { value: this.era != null ? eras.indexOf(this.era) : eras.length - 1, minValue: 0, maxValue: eras.length - 1 };
            }
            case 'year':
                return { value: this.year, minValue: 1, maxValue: 9999 };
            case 'month':
                return { value: this.month, minValue: 1, maxValue: this.calendar.getMaximumMonthsInYear() };
            case 'day':
                return { value: this.day, minValue: 1, maxValue: this.calendar.getMaximumDaysInMonth() };
            case 'dayPeriod':
                return { value: this.dayPeriod, minValue: 0, maxValue: 1 };
            case 'hour': {
                let minValue = 0;
                let maxValue = 23;
                if (this.hourCycle === 'h12') {
                    minValue = 1;
                    maxValue = 12;
                } else if (this.hourCycle === 'h11') {
                    maxValue = 11;
                }
                return { value: this.hour, minValue, maxValue };
            }
            case 'minute':
                return { value: this.minute, minValue: 0, maxValue: 59 };
            case 'second':
                return { value: this.second, minValue: 0, maxValue: 59 };
        }
        return undefined;
    }

    private field(name: string): unknown {
        return (this as unknown as Record<string, unknown>)[name];
    }

    private assign(name: string, value: unknown): void {
        (this as unknown as Record<string, unknown>)[name] = value;
    }
}

function cycleValue(value: number, amount: number, min: number, max: number, round = false): number {
    let result = value;
    if (round) {
        result += Math.sign(amount);
        if (result < min) result = max;
        const div = Math.abs(amount);
        result = amount > 0 ? Math.ceil(result / div) * div : Math.floor(result / div) * div;
        if (result > max) result = min;
    } else {
        result += amount;
        if (result < min) result = max - (min - result - 1);
        else if (result > max) result = min + (result - max - 1);
    }
    return result;
}

function toHourCycle(hour: number, hourCycle: HourCycle): [number | null, number] {
    let result = hour;
    let dayPeriod: number | null = hour >= 12 ? 1 : 0;
    switch (hourCycle) {
        case 'h11':
            if (result >= 12) result -= 12;
            break;
        case 'h12':
            if (result === 0) result = 12;
            else if (result > 12) result -= 12;
            break;
        case 'h23':
            dayPeriod = null;
            break;
        case 'h24':
            result += 1;
            dayPeriod = null;
            break;
    }
    return [dayPeriod, result];
}

function fromHourCycle(hour: number, dayPeriod: number, hourCycle: HourCycle): number {
    let result = hour;
    switch (hourCycle) {
        case 'h11':
            if (dayPeriod === 1) result += 12;
            break;
        case 'h12':
            if (result === 12) result = 0;
            if (dayPeriod === 1) result += 12;
            break;
        case 'h24':
            result -= 1;
            break;
    }
    return result;
}

/* ----------------------------------------------------------------------------
 * Field options (utils.ts)
 * ------------------------------------------------------------------------- */

export interface FormatterOptions {
    timeZone?: string;
    hideTimeZone?: boolean;
    granularity?: Granularity;
    maxGranularity?: 'year' | 'month' | Granularity;
    hourCycle?: 12 | 24;
    showEra?: boolean;
    shouldForceLeadingZeros?: boolean;
}

export function getFormatOptions(options: FormatterOptions): Intl.DateTimeFormatOptions {
    const defaults = options.shouldForceLeadingZeros ? TWO_DIGIT_FIELD_OPTIONS : DEFAULT_FIELD_OPTIONS;
    const granularity = options.granularity || 'minute';
    const keys = Object.keys(defaults);
    let startIdx = keys.indexOf(options.maxGranularity ?? 'year');
    if (startIdx < 0) startIdx = 0;
    let endIdx = keys.indexOf(granularity);
    if (endIdx < 0) endIdx = 2;
    if (startIdx > endIdx) throw new Error('maxGranularity must be greater than granularity');
    const opts: Record<string, unknown> = {};
    for (const key of keys.slice(startIdx, endIdx + 1)) opts[key] = defaults[key];
    if (options.hourCycle != null) opts.hour12 = options.hourCycle === 12;
    opts.timeZone = options.timeZone || 'UTC';
    const hasTime = granularity === 'hour' || granularity === 'minute' || granularity === 'second';
    if (hasTime && options.timeZone && !options.hideTimeZone) opts.timeZoneName = 'short';
    if (options.showEra && startIdx === 0) opts.era = 'short';
    return opts as Intl.DateTimeFormatOptions;
}

/** Granularity that the value kind supports: hour, minute and second need a time. */
function defaultGranularity(value: DateValue | null): Granularity {
    return value && 'minute' in value ? 'minute' : 'day';
}

/** Convert a value into a calendar, returning undefined for an absent value. */
function convertValue(value: DateValue | null | undefined, calendar: Calendar): DateValue | null | undefined {
    if (value === null) return null;
    if (!value) return undefined;
    return toCalendar(value, calendar);
}

/** A value in the display calendar: the placeholder, or today at midnight in the zone. */
export function createPlaceholderDate(placeholderValue: DateValue | null, granularity: Granularity, calendar: Calendar, timeZone: string | undefined): DateValue {
    if (placeholderValue) return convertValue(placeholderValue, calendar)!;
    const date = toCalendar(now(timeZone ?? getLocalTimeZone()).set({ hour: 0, minute: 0, second: 0, millisecond: 0 }), calendar);
    if (granularity === 'day') return toCalendarDate(date);
    if (!timeZone) return toCalendarDateTime(date);
    return date;
}

/* ----------------------------------------------------------------------------
 * Built-in validation (utils.ts getValidationResult)
 * ------------------------------------------------------------------------- */

export interface BuiltinMessages {
    readonly rangeUnderflow: string | null;
    readonly rangeOverflow: string | null;
    readonly unavailable: string | null;
}

/** The built-in messages for a committed value. Empty list when valid. */
export function builtinErrors(
    value: DateValue | null,
    minValue: DateValue | null | undefined,
    maxValue: DateValue | null | undefined,
    isDateUnavailable: ((date: DateValue) => boolean) | undefined,
    locale: string,
    options: FormatterOptions,
): readonly string[] {
    const errors: string[] = [];
    if (value == null) return errors;
    const timeZone = new DateFormatter(locale, getFormatOptions(options)).resolvedOptions().timeZone;
    const formatter = new DateFormatter(locale, getFormatOptions(options));
    if (minValue != null && value.compare(minValue) < 0) {
        errors.push(dateString(locale, 'rangeUnderflow').replace('{minValue}', formatter.format(minValue.toDate(timeZone))));
    }
    if (maxValue != null && value.compare(maxValue) > 0) {
        errors.push(dateString(locale, 'rangeOverflow').replace('{maxValue}', formatter.format(maxValue.toDate(timeZone))));
    }
    if (isDateUnavailable?.(value)) errors.push(dateString(locale, 'unavailableDate'));
    return errors;
}

/* ----------------------------------------------------------------------------
 * The field model: calendar, granularity, placeholder and segment view
 * ------------------------------------------------------------------------- */

export interface ModelInput {
    readonly locale: string;
    /** The committed value, or null. */
    readonly value: DateValue | null;
    readonly placeholderValue?: DateValue | null;
    readonly granularity?: Granularity;
    readonly hourCycle?: 12 | 24;
    readonly hideTimeZone?: boolean;
    readonly shouldForceLeadingZeros?: boolean;
    readonly timeZone?: string;
    readonly createCalendar?: (identifier: CalendarIdentifier) => Calendar;
    /** Composition option: `'hour'` drops the era, year, month and day segments (source useDateFieldState `maxGranularity`). */
    readonly maxGranularity?: 'hour';
}

export interface FieldModel {
    readonly locale: string;
    readonly granularity: Granularity;
    readonly calendar: Calendar;
    readonly hourCycle: HourCycle;
    readonly placeholder: DateValue;
    readonly displayTimeZone: string | undefined;
    readonly formatOptions: FormatterOptions;
    readonly dateFormatter: DateFormatter;
    /** The segment types in order that the field edits and displays (source displaySegments). */
    readonly displaySegments: readonly string[];
    /** The committed value converted to the display calendar, or null. */
    readonly calendarValue: DateValue | null;
    /** Segment and literal layout, as the controller and the renderer consume it. */
    readonly showZone: boolean;
    readonly valueKind: 'date' | 'dateTime' | 'zoned';
}

/** The resolved model. Throws `TypeError` for an unsupported granularity. */
export function createModel(input: ModelInput): FieldModel {
    const v: DateValue | null = input.value || input.placeholderValue || null;
    const defaultTimeZone = v && 'timeZone' in v ? (v as ZonedDateTime).timeZone : undefined;
    const granularity: Granularity = input.granularity ?? defaultGranularity(v);
    if (v && !(granularity in v)) throw new TypeError(`Invalid granularity ${granularity} for value ${v.toString()}`);
    const resolved = new DateFormatter(input.locale, {
        dateStyle: 'short',
        timeStyle: 'short',
        hour12: input.hourCycle != null ? input.hourCycle === 12 : undefined,
    }).resolvedOptions();
    const identifier = resolved.calendar as CalendarIdentifier;
    const calendar = (input.createCalendar ?? defaultCreateCalendar)(identifier);
    const hourCycle = (resolved.hourCycle ?? 'h23') as HourCycle;
    const formatOptions: FormatterOptions = {
        granularity,
        maxGranularity: input.maxGranularity ?? 'year',
        timeZone: defaultTimeZone ?? input.timeZone,
        hideTimeZone: input.hideTimeZone,
        hourCycle: input.hourCycle,
        shouldForceLeadingZeros: input.shouldForceLeadingZeros,
    };
    const opts = getFormatOptions(formatOptions);
    const dateFormatter = new DateFormatter(input.locale, opts);
    const placeholder = createPlaceholderDate(input.placeholderValue ?? null, granularity, calendar, defaultTimeZone ?? input.timeZone);
    const is12 = hourCycle === 'h11' || hourCycle === 'h12';
    const all: string[] = ['era', 'year', 'month', 'day', 'hour', ...(is12 ? ['dayPeriod'] : []), 'minute', 'second'];
    const maxIndex = all.indexOf(granularity === 'hour' && is12 ? 'dayPeriod' : granularity);
    // With maxGranularity 'hour' the list starts at hour (source useDateFieldState displaySegments, L283 to L287).
    const minIndex = input.maxGranularity ? all.indexOf(input.maxGranularity) : 0;
    const displaySegments = all.slice(minIndex, maxIndex + 1);
    const valueKind: 'date' | 'dateTime' | 'zoned' = v == null ? (granularity === 'day' ? 'date' : 'dateTime') : 'timeZone' in v ? 'zoned' : 'minute' in v ? 'dateTime' : 'date';
    return {
        locale: input.locale,
        granularity,
        calendar,
        hourCycle,
        placeholder,
        displayTimeZone: opts.timeZone as string,
        formatOptions,
        dateFormatter,
        displaySegments,
        calendarValue: convertValue(input.value, calendar) ?? null,
        showZone: !!opts.timeZoneName,
        valueKind,
    };
}

export function defaultCreateCalendar(identifier: CalendarIdentifier): Calendar {
    // Resolved lazily so this module has no import-time side effects beyond the date library.
    return createCalendarOf(identifier);
}


/** The display state of a buffer: the calendar value, the buffer and its time zone. */
export function displayOf(model: FieldModel, buffer: IncompleteDate | null): IncompleteDate {
    if (buffer) return buffer;
    return new IncompleteDate(model.calendar, model.hourCycle, model.calendarValue);
}

/** The value a buffer describes, or null when it is not complete and valid. */
export function committableValue(model: FieldModel, buffer: IncompleteDate): DateValue | null {
    if (!buffer.isComplete(model.displaySegments)) return null;
    const dateValue = buffer.toValue(model.calendarValue ?? model.placeholder);
    if (!buffer.validate(dateValue, model.displaySegments)) return null;
    return toCalendar(dateValue, model.calendarValue?.calendar ?? new GregorianCalendar());
}

/** The constrained value of a complete but invalid buffer (source confirmPlaceholder). */
export function constrainedValue(model: FieldModel, buffer: IncompleteDate): DateValue {
    const dateValue = buffer.toValue(model.calendarValue ?? model.placeholder);
    return toCalendar(dateValue, model.calendarValue?.calendar ?? new GregorianCalendar());
}

export interface SegmentView {
    /** Stable key: the type for editable segments and the zone, `literal-<n>` for literals. */
    readonly key: string;
    readonly type: SegmentType;
    readonly text: string;
    readonly value: number | null;
    readonly minValue: number | null;
    readonly maxValue: number | null;
    readonly isPlaceholder: boolean;
    readonly placeholder: string;
    readonly editable: boolean;
    readonly valueText: string;
    readonly label: string;
}

/**
 * The displayed segments for a buffer (source processSegments). Numeric
 * segments use the raw buffer numbers, so a temporarily invalid date such as
 * 30 February is shown as typed.
 */
export function segmentsOf(model: FieldModel, buffer: IncompleteDate | null, displayNames?: { of(type: string): string | undefined }): SegmentView[] {
    const display = displayOf(model, buffer);
    const dateValue = display.toValue(model.calendarValue ?? model.placeholder).toDate(model.displayTimeZone ?? 'UTC');
    // Source useDateFieldState showEra: a Gregorian BC date adds the era segment.
    const showEra = model.calendar.identifier === 'gregory' && display.era === 'BC';
    const formatter = showEra ? new DateFormatter(model.locale, getFormatOptions({ ...model.formatOptions, showEra: true })) : model.dateFormatter;
    const parts = formatter.formatToParts(dateValue);
    const numbers = numberFormatter(model.locale, { useGrouping: false });
    const twoDigits = numberFormatter(model.locale, { useGrouping: false, minimumIntegerDigits: 2 });
    const resolved = formatter.resolvedOptions();
    const texts = parts.map((part) => {
        if (part.type === 'year' || part.type === 'month' || part.type === 'day' || part.type === 'hour') {
            const raw = (display as unknown as Record<string, number | null>)[part.type] ?? 0;
            return resolved[part.type as 'year'] === '2-digit' ? twoDigits.format(raw) : numbers.format(raw);
        }
        return part.value;
    });
    const out: SegmentView[] = [];
    let literalIndex = 0;
    const literal = (text: string) => {
        out.push({ key: `literal-${literalIndex++}`, type: 'literal', text, value: null, minValue: null, maxValue: null, isPlaceholder: false, placeholder: '', editable: false, valueText: '', label: '' });
    };
    const is12 = model.hourCycle === 'h11' || model.hourCycle === 'h12';
    parts.forEach((part, index) => {
        const type = (TYPE_MAPPING[part.type] ?? part.type) as SegmentType;
        const isEditable = !!EDITABLE[type] && !(type === 'era' && model.calendar.getEras().length === 1);
        const text = texts[index] ?? part.value;
        if (type === 'literal') {
            literal(part.value);
            return;
        }
        if (type === 'timeZoneName') {
            out.push({ key: 'timeZoneName', type, text: part.value, value: null, minValue: null, maxValue: null, isPlaceholder: false, placeholder: '', editable: false, valueText: '', label: '' });
            return;
        }
        if (type === 'hour') literal(LRI);
        const isPlaceholder = isEditable && (display as unknown as Record<string, unknown>)[type] == null;
        const placeholder = isEditable ? placeholderText(type, text, model.locale) : '';
        const limits = display.getSegmentLimits(type);
        const valueText = !isPlaceholder ? valueTextOf(model, type, text, display, dateValue) : '';
        out.push({
            key: type,
            type,
            text: isPlaceholder ? placeholder : text,
            value: isPlaceholder ? null : (limits?.value ?? null),
            minValue: isEditable && limits ? limits.minValue : null,
            maxValue: isEditable && limits ? limits.maxValue : null,
            isPlaceholder,
            placeholder,
            editable: isEditable,
            valueText,
            label: displayNames?.of(type) ?? dateString(model.locale, type as 'year'),
        });
        if (type === 'hour' && model.granularity === 'hour') literal(PDI);
        else if ((type === 'minute' || type === 'second' || type === 'hour') && type === model.granularity) literal(PDI);
    });
    void is12;
    return out;
}

/** The era names a user can type (source useDateSegment eras): the common prefix is removed. */
export function erasOf(model: FieldModel): Array<{ era: string; formatted: string }> {
    const date = toCalendar(new CalendarDate(1, 1, 1), model.calendar);
    const formatter = new DateFormatter(model.locale, { year: 'numeric', era: 'narrow', timeZone: 'UTC' });
    const eras = model.calendar.getEras().map((era) => {
        const eraDate = date.set({ year: 1, month: 1, day: 1, era } as never).toDate('UTC');
        return { era, formatted: formatter.formatToParts(eraDate).find((part) => part.type === 'era')?.value ?? era };
    });
    const prefix = commonPrefixLength(eras.map((entry) => entry.formatted));
    return eras.map((entry) => ({ era: entry.era, formatted: entry.formatted.slice(prefix) }));
}

function commonPrefixLength(strings: string[]): number {
    const sorted = [...strings].sort();
    const first = sorted[0] ?? '';
    const last = sorted[sorted.length - 1] ?? '';
    for (let i = 0; i < first.length; i++) if (first[i] !== last[i]) return i;
    return 0;
}

function placeholderText(type: string, value: string, locale: string): string {
    if (type === 'era' || type === 'dayPeriod') return value;
    if (type === 'year' || type === 'month' || type === 'day') return datePlaceholder(locale, type);
    return '––';
}

function valueTextOf(model: FieldModel, type: string, text: string, display: IncompleteDate, dateValue: Date): string {
    if (type === 'month') {
        const monthText = new DateFormatter(model.locale, { month: 'long', timeZone: model.displayTimeZone ?? 'UTC', calendar: model.calendar.identifier }).format(dateValue);
        return monthText !== text ? `${text} – ${monthText}` : monthText;
    }
    if (type === 'hour') {
        return new DateFormatter(model.locale, { hour: 'numeric', hour12: model.hourCycle === 'h11' || model.hourCycle === 'h12', timeZone: model.displayTimeZone ?? 'UTC' }).format(dateValue);
    }
    void display;
    return text;
}

/** Edit-buffer ordering helper for the controller: the editable keys in display order. */
export function editableKeys(segments: readonly SegmentView[]): string[] {
    return segments.filter((segment) => segment.editable).map((segment) => segment.key);
}
