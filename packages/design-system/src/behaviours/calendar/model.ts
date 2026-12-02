/**
 * The calendar's pure date model (contract sections 5.2, 5.3, 5.9 and 12):
 * alignment, constraint, navigation targets, selection proposals, the
 * descriptor builder and the labels. No DOM, no top-level `window` or
 * `document`. Ported from the pinned Adobe source (commit
 * aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2: react-stately/src/calendar and
 * react-aria/src/calendar), with the Keel differences the contract records.
 *
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or implied.
 */
import {
    type Calendar,
    CalendarDate,
    type CalendarIdentifier,
    type DateDuration,
    DateFormatter,
    type DayOfWeek,
    endOfMonth,
    endOfWeek,
    getDayOfWeek,
    getLocalTimeZone,
    getWeeksInMonth,
    GregorianCalendar,
    isSameDay,
    isSameMonth,
    isSameYear,
    maxDate,
    minDate,
    startOfMonth,
    startOfWeek,
    startOfYear,
    toCalendar,
    toCalendarDate,
    type DateValue,
} from '../../internal/date';
import type { Normalised } from './options';
import { formatString, stringsFor, type CalendarStrings } from './strings';
import type {
    CalendarCellView,
    CalendarGridView,
    CalendarOverlay,
    CalendarPickerView,
    CalendarView,
    CalendarWeekView,
    CalendarWeekdayView,
} from './types';

/** The environment the model needs; observed by the owner and handed in as event data. */
export interface Env {
    readonly locale: string;
    readonly calendar: string;
    readonly timeZone: string;
    readonly direction: 'ltr' | 'rtl';
}

/** Everything the pure functions read. The machine context extends it. */
export interface Core {
    readonly opts: Normalised;
    readonly env: Env;
    readonly cal: Calendar;
    readonly today: CalendarDate;
    readonly values: readonly DateValue[];
    readonly focused: CalendarDate;
    readonly start: CalendarDate;
    /** Externally supplied selection state (range-calendar), or null/absent. */
    readonly overlay?: CalendarOverlay | null;
}

/** The options the pure functions read: the overlay narrows the bounds and replaces availability. */
export function effectiveOptions(base: Normalised, overlay: CalendarOverlay | null | undefined): Normalised {
    if (!overlay) return base;
    let min = base.min;
    let max = base.max;
    if (overlay.min) {
        const narrowed = parseIso(overlay.min);
        min = min ? (maxDate(min, narrowed) ?? narrowed) : narrowed;
    }
    if (overlay.max) {
        const narrowed = parseIso(overlay.max);
        max = max ? (minDate(max, narrowed) ?? narrowed) : narrowed;
    }
    return { ...base, min, max, isDateUnavailable: overlay.isDateUnavailable ?? base.isDateUnavailable };
}

function inIsoRange(date: CalendarDate, range: { start: CalendarDate; end: CalendarDate } | null): boolean {
    return range !== null && date.compare(range.start) >= 0 && date.compare(range.end) <= 0;
}
function parsedRange(range: { readonly start: string; readonly end: string } | null): { start: CalendarDate; end: CalendarDate } | null {
    return range ? { start: parseIso(range.start), end: parseIso(range.end) } : null;
}

// --- helpers ported from react-stately/src/calendar/utils.ts -------------------------

export function isOutOfBounds(date: DateValue, min: DateValue | null, max: DateValue | null): boolean {
    return (min != null && date.compare(min) < 0) || (max != null && date.compare(max) > 0);
}

export function constrainValue(date: CalendarDate, min: DateValue | null, max: DateValue | null): CalendarDate {
    let result = date;
    if (min) result = maxDate(result, toCalendarDate(min)) ?? result;
    if (max) result = minDate(result, toCalendarDate(max)) ?? result;
    return result;
}

function weekStart(date: CalendarDate, locale: string, firstDay: DayOfWeek | undefined): CalendarDate {
    return startOfWeek(date, locale, firstDay);
}

export function alignStart(
    date: CalendarDate,
    duration: DateDuration,
    locale: string,
    min: DateValue | null,
    max: DateValue | null,
    firstDay?: DayOfWeek,
): CalendarDate {
    let aligned = date;
    if (duration.years) aligned = startOfYear(date);
    else if (duration.months) aligned = startOfMonth(date);
    else if (duration.weeks || (duration.days && duration.days > 7)) aligned = weekStart(date, locale, firstDay);
    return constrainStart(date, aligned, duration, locale, min, max, firstDay);
}

export function alignEnd(
    date: CalendarDate,
    duration: DateDuration,
    locale: string,
    min: DateValue | null,
    max: DateValue | null,
    firstDay?: DayOfWeek,
): CalendarDate {
    const d = { ...duration };
    if (d.days) d.days--;
    else if (d.weeks) d.weeks--;
    else if (d.months) d.months--;
    else if (d.years) d.years--;
    const aligned = alignStart(date, duration, locale, null, null, firstDay).subtract(d);
    return constrainStart(date, aligned, duration, locale, min, max, firstDay);
}

export function alignCenter(
    date: CalendarDate,
    duration: DateDuration,
    locale: string,
    min: DateValue | null,
    max: DateValue | null,
    firstDay?: DayOfWeek,
): CalendarDate {
    const half: DateDuration = {};
    for (const key of Object.keys(duration) as (keyof DateDuration)[]) {
        const amount = duration[key] ?? 0;
        let value = Math.floor(amount / 2);
        if (value > 0 && amount % 2 === 0) value--;
        half[key] = value;
    }
    const aligned = alignStart(date, duration, locale, null, null, firstDay).subtract(half);
    return constrainStart(date, aligned, duration, locale, min, max, firstDay);
}

export function constrainStart(
    date: CalendarDate,
    aligned: CalendarDate,
    duration: DateDuration,
    locale: string,
    min: DateValue | null,
    max: DateValue | null,
    firstDay?: DayOfWeek,
): CalendarDate {
    let result = aligned;
    if (min && date.compare(min) >= 0) result = maxDate(result, alignStart(toCalendarDate(min), duration, locale, null, null, firstDay)) ?? result;
    if (max && date.compare(max) <= 0) result = minDate(result, alignEnd(toCalendarDate(max), duration, locale, null, null, firstDay)) ?? result;
    return result;
}

export function previousAvailableDate(
    date: CalendarDate,
    min: DateValue,
    unavailable: ((date: CalendarDate) => boolean) | undefined,
): CalendarDate | null {
    if (!unavailable) return date;
    let result = date;
    while (result.compare(min) >= 0 && unavailable(result)) result = result.subtract({ days: 1 });
    return result.compare(min) >= 0 ? result : null;
}

export function isEqualDuration(a: DateDuration, b: DateDuration): boolean {
    return a === b || (a.days === b.days && a.weeks === b.weeks && a.months === b.months && a.years === b.years);
}

export function unitDuration(duration: DateDuration): DateDuration {
    const unit: DateDuration = { ...duration };
    for (const key of Object.keys(duration) as (keyof DateDuration)[]) unit[key] = 1;
    return unit;
}

// --- host callback wrapper ------------------------------------------------------------

const reported = new WeakSet<object>();

function reportHostError(error: unknown): void {
    const g = globalThis as { reportError?: (error: unknown) => void };
    if (typeof g.reportError === 'function') g.reportError(error);
    else queueMicrotask(() => {
        throw error;
    });
}

/** `isDateUnavailable` with the contract's failure rule: a throw is reported once per snapshot and the date is unavailable. */
export function availability(opts: Normalised): (date: CalendarDate) => boolean {
    const fn = opts.isDateUnavailable;
    if (!fn) return () => false;
    const memo = new Map<string, boolean>();
    return (date) => {
        const key = date.toString();
        const known = memo.get(key);
        if (known !== undefined) return known;
        let result: boolean;
        try {
            result = Boolean(fn(date));
        } catch (error: unknown) {
            if (!reported.has(opts)) {
                reported.add(opts);
                reportHostError(error);
            }
            result = true;
        }
        memo.set(key, result);
        return result;
    };
}

// --- window --------------------------------------------------------------------------

export function visibleEnd(start: CalendarDate, duration: DateDuration): CalendarDate {
    const d = { ...duration };
    if (d.days) d.days--;
    else d.days = -1;
    return start.add(d);
}

export function pageDuration(opts: Normalised): DateDuration {
    return opts.pageBehavior === 'visible' ? opts.duration : unitDuration(opts.duration);
}

/** The source's `getStartDate`: the initial window for `focused`. */
export function initialStart(core: Pick<Core, 'opts' | 'env'>, focused: CalendarDate): CalendarDate {
    const { opts, env } = core;
    const fd = opts.firstDayOfWeek;
    switch (opts.selectionAlignment) {
        case 'start':
            return alignStart(focused, opts.duration, env.locale, opts.min, opts.max, fd);
        case 'end':
            return alignEnd(focused, opts.duration, env.locale, opts.min, opts.max, fd);
        default:
            return alignCenter(focused, opts.duration, env.locale, opts.min, opts.max, fd);
    }
}

/** The window follows a focused date that left it (source: derived state during render). */
export function followWindow(core: Pick<Core, 'opts' | 'env'>, focused: CalendarDate, start: CalendarDate): CalendarDate {
    const { opts, env } = core;
    const end = visibleEnd(start, opts.duration);
    if (focused.compare(start) < 0) return alignEnd(focused, opts.duration, env.locale, opts.min, opts.max, opts.firstDayOfWeek);
    if (focused.compare(end) > 0) return alignStart(focused, opts.duration, env.locale, opts.min, opts.max, opts.firstDayOfWeek);
    return start;
}

export interface Target {
    readonly date: CalendarDate;
    readonly start: CalendarDate;
}

export function moveTo(core: Core, date: CalendarDate): Target {
    const constrained = constrainValue(date, core.opts.min, core.opts.max);
    return { date: constrained, start: followWindow(core, constrained, core.start) };
}

export function pageTarget(core: Core, direction: 1 | -1): Target {
    const { opts, env } = core;
    const duration = pageDuration(opts);
    const base = direction === 1 ? core.start.add(duration) : core.start.subtract(duration);
    const moved = direction === 1 ? core.focused.add(duration) : core.focused.subtract(duration);
    const date = constrainValue(moved, opts.min, opts.max);
    const start = alignStart(
        constrainStart(core.focused, base, duration, env.locale, opts.min, opts.max, opts.firstDayOfWeek),
        duration,
        env.locale,
        null,
        null,
        opts.firstDayOfWeek,
    );
    return { date, start: followWindow(core, date, start) };
}

function sectionTarget(core: Core, direction: 1 | -1, larger: boolean): Target {
    const { opts } = core;
    const duration = opts.duration;
    const step = (d: DateDuration): CalendarDate => (direction === 1 ? core.focused.add(d) : core.focused.subtract(d));
    if (!larger && !duration.days) return moveTo(core, step(unitDuration(duration)));
    if (duration.days) return pageTarget(core, direction);
    if (duration.weeks) return moveTo(core, step({ months: 1 }));
    return moveTo(core, step({ years: 1 }));
}

/** Where a key moves the focused date, or null when the key is not a navigation key or nothing would move. */
export function keyTarget(core: Core, key: string, shift: boolean, direction: 'ltr' | 'rtl'): Target | null {
    const { opts, env } = core;
    const d = opts.duration;
    const fd = opts.firstDayOfWeek;
    let target: Target | null = null;
    switch (key) {
        case 'ArrowRight':
            target = moveTo(core, direction === 'rtl' ? core.focused.subtract({ days: 1 }) : core.focused.add({ days: 1 }));
            break;
        case 'ArrowLeft':
            target = moveTo(core, direction === 'rtl' ? core.focused.add({ days: 1 }) : core.focused.subtract({ days: 1 }));
            break;
        case 'ArrowDown':
            target = d.days ? pageTarget(core, 1) : moveTo(core, core.focused.add({ weeks: 1 }));
            break;
        case 'ArrowUp':
            target = d.days ? pageTarget(core, -1) : moveTo(core, core.focused.subtract({ weeks: 1 }));
            break;
        case 'PageDown':
            target = sectionTarget(core, 1, shift);
            break;
        case 'PageUp':
            target = sectionTarget(core, -1, shift);
            break;
        case 'Home':
            if (d.days) target = moveTo(core, core.start);
            else if (d.weeks) target = moveTo(core, startOfWeek(core.focused, env.locale, fd));
            else target = moveTo(core, startOfMonth(core.focused));
            break;
        case 'End':
            if (d.days) target = moveTo(core, visibleEnd(core.start, d));
            else if (d.weeks) target = moveTo(core, endOfWeek(core.focused, env.locale, fd));
            else target = moveTo(core, endOfMonth(core.focused));
            break;
        default:
            return null;
    }
    return isSameDay(target.date, core.focused) && isSameDay(target.start, core.start) ? null : target;
}

export function previousUnavailable(core: Core): boolean {
    const prev = core.start.subtract({ days: 1 });
    return isSameDay(prev, core.start) || isOutOfBounds(prev, core.opts.min, core.opts.max);
}
export function nextUnavailable(core: Core): boolean {
    const end = visibleEnd(core.start, core.opts.duration);
    const next = end.add({ days: 1 });
    return isSameDay(next, end) || isOutOfBounds(next, core.opts.min, core.opts.max);
}

// --- conversion -----------------------------------------------------------------------

export function toDisplay(value: DateValue, cal: Calendar): CalendarDate {
    return toCalendar(toCalendarDate(value), cal);
}

export function isoOf(value: DateValue | CalendarDate): string {
    return value.toString();
}

// --- selection ------------------------------------------------------------------------

/** The source's `normalizeValue`: constrain, step back to an available date, emit in the value's calendar, keep time. */
export function normaliseValue(core: Core, date: CalendarDate, unavailable: (date: CalendarDate) => boolean): DateValue | null {
    const { opts } = core;
    const constrained = constrainValue(date, opts.min, opts.max);
    const lower = opts.min ?? minDate(constrained, core.start) ?? constrained;
    const prev = previousAvailableDate(constrained, lower, opts.isDateUnavailable ? unavailable : undefined);
    if (!prev) return null;
    const base = core.values[0];
    const calendarValue = toCalendar(prev, base?.calendar ?? new GregorianCalendar());
    if (base && 'hour' in base) return base.set(calendarValue) as DateValue;
    return calendarValue;
}

/** The complete value a press on `date` proposes, or null when no date is available. */
export function proposal(core: Core, date: CalendarDate): { values: readonly DateValue[]; date: DateValue } | null {
    const unavailable = availability(core.opts);
    const normalised = normaliseValue(core, date, unavailable);
    if (!normalised) return null;
    if (core.opts.selectionMode === 'multiple') {
        const index = core.values.findIndex((value) => isSameDay(value, normalised));
        const values = index >= 0 ? [...core.values.slice(0, index), ...core.values.slice(index + 1)] : [...core.values, normalised];
        return { values, date: normalised };
    }
    return { values: [normalised], date: normalised };
}

export function sameValues(a: readonly DateValue[], b: readonly DateValue[]): boolean {
    return a.length === b.length && a.every((value, index) => {
        const other = b[index];
        return other !== undefined && value.compare(other) === 0 && value.calendar.identifier === other.calendar.identifier;
    });
}

// --- formatting ------------------------------------------------------------------------

const formatters = new Map<string, DateFormatter>();
function formatter(locale: string, options: Intl.DateTimeFormatOptions): DateFormatter {
    const key = `${locale}|${JSON.stringify(options)}`;
    let found = formatters.get(key);
    if (!found) {
        if (formatters.size > 200) formatters.clear();
        found = new DateFormatter(locale, options);
        formatters.set(key, found);
    }
    return found;
}

function eraFormat(date: CalendarDate | undefined): 'short' | undefined {
    return date?.calendar.identifier === 'gregory' && date.era === 'BC' ? 'short' : undefined;
}

function formattable(date: CalendarDate): CalendarDate {
    return date.calendar.getFormattableMonth ? date.calendar.getFormattableMonth(date) : date;
}

/** Source `formatRange` over `formatRangeToParts`: start and end joined by the localised `dateRange` string. */
function formatRange(f: DateFormatter, strings: CalendarStrings, start: CalendarDate, end: CalendarDate, tz: string): string {
    const parts = f.formatRangeToParts(start.toDate(tz), end.toDate(tz));
    let separator = -1;
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (!part) continue;
        if (part.source === 'shared' && part.type === 'literal') separator = i;
        else if (part.source === 'endRange') break;
    }
    let from = '';
    let to = '';
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (!part) continue;
        if (i < separator) from += part.value;
        else if (i > separator) to += part.value;
    }
    return formatString(strings.dateRange, { startDate: from, endDate: to });
}

/** The visible range, either as a title (`aria` false: Intl range) or in the aria wording. */
export function rangeText(core: Core, startDate: CalendarDate, endDate: CalendarDate, aria: boolean): string {
    const { env } = core;
    const strings = stringsFor(env.locale);
    const tz = env.timeZone;
    const era = eraFormat(startDate) ?? eraFormat(endDate);
    const monthFormat = formatter(env.locale, { month: 'long', year: 'numeric', era, calendar: startDate.calendar.identifier, timeZone: tz });
    const dayFormat = formatter(env.locale, { month: 'long', year: 'numeric', day: 'numeric', era, calendar: startDate.calendar.identifier, timeZone: tz });
    if (isSameDay(startDate, startOfMonth(startDate))) {
        const startMonth = formattable(startDate);
        const endMonth = formattable(endDate);
        if (isSameDay(endDate, endOfMonth(startDate))) return monthFormat.format(startMonth.toDate(tz));
        if (isSameDay(endDate, endOfMonth(endDate)))
            return aria
                ? formatRange(monthFormat, strings, startMonth, endMonth, tz)
                : monthFormat.formatRange(startMonth.toDate(tz), endMonth.toDate(tz));
    }
    return aria
        ? formatRange(dayFormat, strings, startDate, endDate, tz)
        : dayFormat.formatRange(startDate.toDate(tz), endDate.toDate(tz));
}

export function selectionText(core: Core): string {
    const { env, values, overlay } = core;
    if (overlay) {
        if (overlay.anchor || !overlay.committed) return '';
        const start = toCalendar(parseIso(overlay.committed.start), core.cal);
        const end = toCalendar(parseIso(overlay.committed.end), core.cal);
        const strings = stringsFor(env.locale);
        const f = formatter(env.locale, {
            weekday: 'long',
            month: 'long',
            year: 'numeric',
            day: 'numeric',
            era: eraFormat(start) ?? eraFormat(end),
            timeZone: env.timeZone,
        });
        if (isSameDay(start, end)) return formatString(strings.selectedDateDescription, { date: f.format(start.toDate(env.timeZone)) });
        return formatString(strings.selectedRangeDescription, { dateRange: formatRange(f, strings, start, end, env.timeZone) });
    }
    if (!values.length) return '';
    const strings = stringsFor(env.locale);
    const first = toDisplay(values[0] as DateValue, core.cal);
    const last = toDisplay(values[values.length - 1] as DateValue, core.cal);
    const f = formatter(env.locale, {
        weekday: 'long',
        month: 'long',
        year: 'numeric',
        day: 'numeric',
        era: eraFormat(first) ?? eraFormat(last),
        timeZone: env.timeZone,
    });
    if (isSameDay(first, last)) return formatString(strings.selectedDateDescription, { date: f.format(first.toDate(env.timeZone)) });
    const dates = values.map((value) => f.format(toDisplay(value, core.cal).toDate(env.timeZone)));
    let list: string;
    try {
        list = new Intl.ListFormat(env.locale).format(dates);
    } catch {
        list = dates.join(', ');
    }
    return formatString(strings.selectedDateDescription, { date: list });
}

function displayName(locale: string, field: 'month' | 'year'): string {
    try {
        const name = new Intl.DisplayNames(locale, { type: 'dateTimeField' }).of(field);
        if (name) return name;
    } catch {
        // `dateTimeField` is unsupported in this engine or the locale is unknown: fall through.
    }
    return field;
}

function headingFormatter(core: Core): DateFormatter {
    const { opts, env } = core;
    const days = Boolean(opts.duration.days || opts.duration.weeks);
    const gregorianBc = core.start.calendar.identifier === 'gregory' && core.start.era === 'BC';
    return formatter(env.locale, {
        day: opts.headingFormat.day ?? (days ? 'numeric' : undefined),
        month: opts.headingFormat.month ?? 'long',
        year: opts.headingFormat.year ?? 'numeric',
        era: opts.headingFormat.era ?? (gregorianBc ? 'short' : undefined),
        calendar: core.start.calendar.identifier,
        timeZone: env.timeZone,
    });
}

// --- grids ----------------------------------------------------------------------------

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

function dayKey(date: CalendarDate): string {
    const g = toCalendar(date, new GregorianCalendar());
    return DAY_KEYS[new Date(Date.UTC(g.year, g.month - 1, g.day)).getUTCDay()] ?? 'sun';
}

/** The source's `getDatesInWeek`: seven dates (or `days` if fewer), `null` placeholders at the calendar-system edge. */
export function datesInWeek(core: Core, weekIndex: number, from: CalendarDate): (CalendarDate | null)[] {
    const { opts, env } = core;
    let date = from.add({ weeks: weekIndex });
    const dates: (CalendarDate | null)[] = [];
    const days = opts.duration.days && opts.duration.days < 7 ? opts.duration.days : 7;
    if (days === 7) {
        date = startOfWeek(date, env.locale, opts.firstDayOfWeek);
        const dayOfWeek = getDayOfWeek(date, env.locale, opts.firstDayOfWeek);
        for (let i = 0; i < dayOfWeek; i++) dates.push(null);
    }
    while (dates.length < days) {
        dates.push(date);
        const next = date.add({ days: 1 });
        if (isSameDay(date, next)) break;
        date = next;
    }
    while (dates.length < days) dates.push(null);
    return dates;
}

function weeksInGrid(core: Core, from: CalendarDate): number {
    const { opts, env } = core;
    let weeks = opts.weeksInMonth || getWeeksInMonth(from, env.locale, opts.firstDayOfWeek);
    if (opts.duration.weeks || opts.duration.days) {
        weeks = opts.duration.weeks ?? 0;
        if (opts.duration.days) weeks += Math.ceil(opts.duration.days / 7);
    }
    return weeks;
}

/** First dates of the grids: one per month for month and year durations, one grid otherwise. */
export function gridStarts(core: Core): CalendarDate[] {
    const { opts } = core;
    const end = visibleEnd(core.start, opts.duration);
    if (!(opts.duration.months || opts.duration.years)) return [core.start];
    const starts: CalendarDate[] = [];
    let current = core.start;
    for (let guard = 0; guard < 240 && current.compare(end) <= 0; guard++) {
        starts.push(current);
        const next = startOfMonth(current).add({ months: 1 });
        // Adding may clamp at the end of the calendar system: stop rather than invent a grid.
        if (next.compare(current) <= 0 || isSameMonth(next, current)) break;
        current = next;
    }
    return starts;
}

export interface Model {
    readonly view: CalendarView;
    /** Strings of the structure only: a change means the host must render again. */
    readonly signature: string;
    /** The effective invalid flag (option, or a selected date unavailable or out of bounds). */
    readonly invalid: boolean;
    readonly empty: boolean;
    readonly rangeDescription: string;
    readonly selectionDescription: string;
    /** The aria range description of each grid (its own month, or the whole range). */
    readonly gridDescriptions: readonly string[];
}

function freeze<T>(value: T): T {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const key of Object.keys(value)) freeze((value as Record<string, unknown>)[key]);
    }
    return value;
}

function monthPicker(core: Core): CalendarPickerView {
    const { env, opts } = core;
    const f = formatter(env.locale, { month: opts.monthPickerFormat, calendar: core.focused.calendar.identifier, timeZone: env.timeZone });
    const items: { id: string; date: string; text: string }[] = [];
    const count = core.focused.calendar.getMonthsInYear(core.focused);
    for (let i = 1; i <= count; i++) {
        const date = core.focused.set({ month: i });
        items.push({ id: String(i), date: isoOf(date), text: f.format(formattable(date).toDate(env.timeZone)) });
    }
    return { label: displayName(env.locale, 'month'), value: String(core.focused.month), items };
}

function yearPicker(core: Core): CalendarYearItems {
    const { env, opts } = core;
    const f = formatter(env.locale, {
        year: opts.yearPickerFormat.year ?? 'numeric',
        era: opts.yearPickerFormat.era ?? (core.focused.calendar.identifier === 'gregory' && core.focused.era === 'BC' ? 'short' : undefined),
        calendar: core.focused.calendar.identifier,
        timeZone: env.timeZone,
    });
    const visible = opts.visibleYears;
    let low = core.focused.subtract({ years: Math.floor(visible / 2) });
    let high = core.focused.add({ years: Math.ceil(visible / 2) - 1 });
    if (opts.max && high.compare(opts.max) > 0) {
        high = toCalendarDate(opts.max);
        low = high.subtract({ years: visible - 1 });
    }
    if (opts.min && low.compare(opts.min) < 0) {
        low = toCalendarDate(opts.min);
        high = low.add({ years: visible - 1 });
        if (opts.max && high.compare(opts.max) > 0) high = toCalendarDate(opts.max);
    }
    const items: { id: string; date: CalendarDate; text: string }[] = [];
    let date = low;
    let value = 0;
    for (let guard = 0; guard < 2000 && (date.compare(high) <= 0 || isSameYear(date, high)); guard++) {
        const itemDate = date.compare(high) > 0 ? high : date;
        if (isSameYear(itemDate, core.focused)) value = items.length;
        items.push({ id: String(items.length), date: itemDate, text: f.format(itemDate.toDate(env.timeZone)) });
        const next = date.add({ years: 1 });
        if (isSameYear(next, date)) break;
        date = next;
    }
    return { label: displayName(env.locale, 'year'), value: String(value), items: items.map((item) => ({ ...item, date: isoOf(item.date) })) } as CalendarYearItems;
}
type CalendarYearItems = CalendarPickerView;

/** The picker item a `change` names: its date, or null. */
export function pickerDate(core: Core, kind: 'month' | 'year', id: string): CalendarDate | null {
    const picker = kind === 'month' ? monthPicker(core) : yearPicker(core);
    const item = picker.items.find((entry) => entry.id === id);
    if (!item) return null;
    const date = core.focused;
    // Items hold Gregorian ISO strings; map back into the display calendar.
    return toCalendar(toCalendarDate(parseIso(item.date)), date.calendar);
}

function parseIso(iso: string): CalendarDate {
    const match = /^(-?\d+)-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) throw new TypeError(`Invalid ISO date ${iso}`);
    return new CalendarDate(Number(match[1]), Number(match[2]), Number(match[3]));
}
export { parseIso };

export function build(core: Core): Model {
    const { opts, env, cal } = core;
    const strings = stringsFor(env.locale);
    const tz = env.timeZone;
    const unavailable = availability(opts);
    const end = visibleEnd(core.start, opts.duration);
    const starts = gridStarts(core);
    const monthBased = !(opts.duration.days || opts.duration.weeks);
    const overlay = core.overlay ?? null;
    const displayValues = core.values.map((value) => toDisplay(value, cal));
    const highlight = overlay ? parsedRange(overlay.highlight) : null;
    const invalidRange = overlay ? parsedRange(overlay.invalidRange) : null;
    const committed = overlay ? parsedRange(overlay.committed) : null;
    const isSelectedDate = (date: CalendarDate): boolean => (overlay ? inIsoRange(date, highlight) : displayValues.some((value) => isSameDay(value, date)));

    const invalid = overlay
        ? opts.invalid || overlay.invalid
        : opts.invalid || displayValues.some((value) => unavailable(value) || isOutOfBounds(value, opts.min, opts.max));
    const prefix = overlay && committed && !overlay.anchor ? `${selectionText(core)}, ` : '';

    const labelFormat = formatter(env.locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        era: eraFormat(core.focused),
        timeZone: tz,
    });
    const heading = headingFormatter(core);
    const stopOccupied = { done: false };
    const grids: CalendarGridView[] = starts.map((gridStart, index) => {
        const gridEnd = monthBased ? endOfMonth(gridStart) : end;
        const weeks: CalendarWeekView[] = [];
        const count = weeksInGrid(core, gridStart);
        const dayFormat = formatter(env.locale, { day: 'numeric', timeZone: tz, calendar: gridStart.calendar.identifier });
        for (let w = 0; w < count; w++) {
            const dates = datesInWeek(core, w, gridStart);
            const first = dates.find((d): d is CalendarDate => d !== null);
            const cells = dates.map((date): CalendarCellView | null => {
                if (!date) return null;
                const outsideMonth = monthBased ? !isSameMonth(gridStart, date) : false;
                const outsideVisibleRange = date.compare(core.start) < 0 || date.compare(end) > 0;
                const disabledByState = opts.disabled || outsideVisibleRange || isOutOfBounds(date, opts.min, opts.max);
                const disabled = disabledByState || outsideMonth;
                const isUnavailable = unavailable(date);
                const selectable = !disabled && !isUnavailable;
                const isInvalidCell = overlay ? inIsoRange(date, invalidRange) : invalid && isSelectedDate(date);
                // Source parity (useCalendarCell): an invalid selected cell that is not disabled stays
                // selected, so a selected date that becomes unavailable shows as selected and invalid (D-059).
                const selected = (isSelectedDate(date) && selectable) || (isInvalidCell && !disabled);
                const today = isSameDay(date, core.today);
                let label = labelFormat.format(date.toDate(tz));
                if (committed && prefix && (isSameDay(date, committed.start) || isSameDay(date, committed.end))) label = prefix + label;
                if (today) label = formatString(selected ? strings.todayDateSelected : strings.todayDate, { date: label });
                else if (selected) label = formatString(strings.dateSelected, { date: label });
                if (opts.min && isSameDay(date, opts.min)) label += `, ${strings.minimumDate}`;
                else if (opts.max && isSameDay(date, opts.max)) label += `, ${strings.maximumDate}`;
                const focused = !disabled && !outsideMonth && isSameDay(date, core.focused) && !stopOccupied.done;
                if (focused) stopOccupied.done = true;
                const dayPart = dayFormat.formatToParts(date.toDate(tz)).find((part) => part.type === 'day');
                let range: CalendarCellView['range'];
                let prompt: string | undefined;
                if (overlay) {
                    if (selected && highlight && inIsoRange(date, highlight)) {
                        const atStart = isSameDay(date, highlight.start);
                        const atEnd = isSameDay(date, highlight.end);
                        range = atStart && atEnd ? 'single' : atStart ? 'start' : atEnd ? 'end' : 'middle';
                    }
                    if (focused && overlay.prompt && selectable)
                        prompt = overlay.prompt === 'start' ? strings.startRangeSelectionPrompt : strings.finishRangeSelectionPrompt;
                }
                return {
                    key: `${isoOf(gridStart)}:${isoOf(date)}`,
                    date: isoOf(date),
                    day: date.day,
                    text: dayPart?.value ?? String(date.day),
                    label,
                    outsideMonth,
                    outsideVisibleRange,
                    disabled,
                    unavailable: isUnavailable,
                    selected,
                    invalid: isInvalidCell,
                    today,
                    focused,
                    ...(range ? { range } : {}),
                    ...(prompt ? { prompt } : {}),
                };
            });
            weeks.push({ key: `${isoOf(gridStart)}:w${isoOf(first ?? gridStart)}`, cells });
        }
        const isDayView = Boolean(opts.duration.days && opts.duration.days < 7);
        const weekdayBase = isDayView ? core.start : startOfWeek(core.today, env.locale, opts.firstDayOfWeek);
        const weekdayCount = isDayView ? (opts.duration.days as number) : 7;
        const short = formatter(env.locale, { weekday: opts.weekdayStyle, timeZone: tz });
        const long = formatter(env.locale, { weekday: 'long', timeZone: tz });
        const weekdays: CalendarWeekdayView[] = [];
        for (let i = 0; i < weekdayCount; i++) {
            const day = weekdayBase.add({ days: i });
            weekdays.push({ key: dayKey(day), text: short.format(day.toDate(tz)), long: long.format(day.toDate(tz)) });
        }
        let headingText: string;
        if (monthBased) headingText = heading.format(formattable(gridStart).toDate(tz));
        else headingText = heading.formatRange(gridStart.toDate(tz), end.toDate(tz));
        return {
            key: isoOf(gridStart),
            index,
            start: isoOf(gridStart),
            end: isoOf(gridEnd),
            heading: headingText,
            weekdays,
            weeks,
        };
    });

    const rangeDescription = rangeText(core, core.start, end, true);
    const focusedCell = grids.flatMap((grid) => grid.weeks.flatMap((week) => week.cells)).find((c) => c?.focused)?.key ?? null;
    const months = monthPicker(core);
    const years = yearPicker(core);
    const view: CalendarView = {
        locale: env.locale,
        calendar: env.calendar,
        timeZone: tz,
        direction: env.direction,
        visibleStart: isoOf(core.start),
        visibleEnd: isoOf(end),
        title: rangeText(core, core.start, end, false),
        rangeDescription,
        previous: { available: !previousUnavailable(core) && !opts.disabled, label: strings.previous },
        next: { available: !nextUnavailable(core) && !opts.disabled, label: strings.next },
        grids,
        monthPicker: months,
        yearPicker: years,
        focused: isoOf(core.focused),
        focusedCell,
        ...(overlay ? { selection: { anchor: overlay.anchor, highlight: overlay.highlight, committed: overlay.committed } } : {}),
    };

    const structure = {
        l: view.locale,
        c: view.calendar,
        z: view.timeZone,
        d: view.direction,
        p: view.previous.label,
        n: view.next.label,
        m: [months.label, months.items.map((i) => [i.id, i.text])],
        y: [years.label, years.items.map((i) => [i.id, i.text])],
        g: grids.map((g) => [
            g.key,
            g.start,
            g.end,
            g.weekdays.map((w) => [w.key, w.text]),
            g.weeks.map((w) => [w.key, w.cells.map((c) => (c ? [c.key, c.date, c.day, c.text, c.outsideMonth, c.outsideVisibleRange] : null))]),
        ]),
    };
    return {
        view: freeze(view),
        signature: JSON.stringify(structure),
        invalid,
        empty: overlay ? overlay.committed === null : core.values.length === 0,
        rangeDescription,
        selectionDescription: selectionText(core),
        gridDescriptions: starts.map((gridStart, index) => (monthBased ? rangeText(core, gridStart, endOfMonth(gridStart), true) : rangeDescription)),
    };
}

/** Resolve the environment parts the model owns (display calendar, default zone) from a locale. */
export function resolveCalendar(locale: string): CalendarIdentifier {
    return new DateFormatter(locale).resolvedOptions().calendar as CalendarIdentifier;
}
export function defaultZone(): string {
    return getLocalTimeZone();
}
