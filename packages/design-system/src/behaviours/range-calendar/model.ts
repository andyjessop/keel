/**
 * The range's pure model (contract 5.2, 5.3): ordering, the selection rule
 * `select`, the contiguity bounds, the keyboard advance, value conversion and
 * the overlay handed to the calendar. No DOM, no top-level `window` or
 * `document`. Ported from the pinned Adobe source (commit
 * aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2: react-stately
 * useRangeCalendarState).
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
    type CalendarDate,
    type DateDuration,
    type DateValue,
    GregorianCalendar,
    isSameDay,
    maxDate,
    minDate,
    toCalendar,
    toCalendarDate,
} from '../../internal/date';
import { type CalendarOverlay, constrainValue, previousAvailableDate } from '../calendar';
import type { RangeNorm } from './options';
import type { RangeValue } from './types';

/** What the pure functions read. The range owner's context extends it. */
export interface RangeCore {
    readonly opts: RangeNorm;
    readonly cal: Calendar;
    readonly value: RangeValue | null;
    readonly anchor: CalendarDate | null;
    readonly focused: CalendarDate;
    readonly visibleStart: CalendarDate;
}

export interface Ordered {
    readonly start: CalendarDate;
    readonly end: CalendarDate;
}

/** The source `makeRange`: ordered, inclusive, `CalendarDate`s. */
export function makeRange(a: DateValue, b: DateValue): Ordered {
    let start = a;
    let end = b;
    if (end.compare(start) < 0) [start, end] = [end, start];
    return { start: toCalendarDate(start), end: toCalendarDate(end) };
}

export function sameRange(a: RangeValue | null, b: RangeValue | null): boolean {
    if (a === null || b === null) return a === b;
    const same = (x: DateValue, y: DateValue): boolean => x.compare(y) === 0 && x.calendar.identifier === y.calendar.identifier;
    return same(a.start, b.start) && same(a.end, b.end);
}

export const display = (date: DateValue, cal: Calendar): CalendarDate => toCalendar(toCalendarDate(date), cal);

/** The committed range ordered, in the display calendar. */
export function committed(core: Pick<RangeCore, 'value' | 'cal'>): Ordered | null {
    if (!core.value) return null;
    const range = makeRange(core.value.start, core.value.end);
    return { start: toCalendar(range.start, core.cal), end: toCalendar(range.end, core.cal) };
}

/** The highlighted range: anchor to accepted focus while choosing, else the committed range. */
export function highlighted(core: RangeCore): Ordered | null {
    if (core.anchor) {
        const range = makeRange(core.anchor, core.focused);
        return { start: toCalendar(range.start, core.cal), end: toCalendar(range.end, core.cal) };
    }
    return committed(core);
}

/** The host's availability callback with the current anchor; a throw fails closed (reported once per call site). */
export function availability(core: Pick<RangeCore, 'opts' | 'anchor'>, report?: (error: unknown) => void): ((date: CalendarDate) => boolean) | undefined {
    const fn = core.opts.isDateUnavailable;
    if (!fn) return undefined;
    const anchor = core.anchor;
    const memo = new Map<string, boolean>();
    return (date) => {
        const key = date.toString();
        const known = memo.get(key);
        if (known !== undefined) return known;
        let result: boolean;
        try {
            result = Boolean(fn(date, anchor));
        } catch (error: unknown) {
            report?.(error);
            result = true;
        }
        memo.set(key, result);
        return result;
    };
}

/** The source `nextUnavailableDate`: the last available date before the next unavailable one, or undefined. */
export function nextUnavailableDate(
    anchor: CalendarDate,
    unavailable: (date: CalendarDate) => boolean,
    duration: DateDuration,
    direction: 1 | -1,
): CalendarDate | undefined {
    let next = anchor.add({ days: direction });
    const low = anchor.subtract(duration);
    const high = anchor.add(duration);
    while ((direction < 0 ? next.compare(low) >= 0 : next.compare(high) <= 0) && !unavailable(next)) next = next.add({ days: direction });
    if (unavailable(next)) return next.add({ days: -direction });
    return undefined;
}

export interface Reach {
    readonly start: CalendarDate | undefined;
    readonly end: CalendarDate | undefined;
}

/** The contiguous available range around the anchor, or null when no narrowing applies (5.3 rule 5). */
export function reach(core: RangeCore, unavailable?: (date: CalendarDate) => boolean): Reach | null {
    const test = unavailable ?? availability(core);
    if (!core.anchor || !test || core.opts.allowsNonContiguousRanges) return null;
    return {
        start: nextUnavailableDate(core.anchor, test, core.opts.duration, -1),
        end: nextUnavailableDate(core.anchor, test, core.opts.duration, 1),
    };
}

/** The effective bounds: the options narrowed by the contiguity reach. */
export function bounds(core: RangeCore, found: Reach | null): { min: DateValue | null; max: DateValue | null } {
    let min = core.opts.min;
    let max = core.opts.max;
    if (found?.start) min = min ? (maxDate(min, found.start) ?? found.start) : found.start;
    if (found?.end) max = max ? (minDate(max, found.end) ?? found.end) : found.end;
    return { min, max };
}

/** The source `selectDate` normalisation: constrain, then step back to an available date; null when none. */
export function select(core: RangeCore, date: CalendarDate, report?: (error: unknown) => void): CalendarDate | null {
    const unavailable = availability(core, report);
    const { min, max } = bounds(core, reach(core, unavailable));
    const constrained = constrainValue(date, min, max);
    return previousAvailableDate(constrained, core.visibleStart, unavailable);
}

/** The source `focusNearestAvailableDate`: the next day, else the previous, unless invalid. */
export function advanceTarget(core: RangeCore, anchor: CalendarDate, report?: (error: unknown) => void): CalendarDate | null {
    const next = { ...core, anchor };
    const unavailable = availability(next, report);
    const found = reach(next, unavailable);
    const invalid = (date: CalendarDate): boolean =>
        (core.opts.min !== null && date.compare(core.opts.min) < 0) ||
        (core.opts.max !== null && date.compare(core.opts.max) > 0) ||
        (found !== null && ((found.start !== undefined && date.compare(found.start) < 0) || (found.end !== undefined && date.compare(found.end) > 0)));
    let target = anchor.add({ days: 1 });
    if (invalid(target)) target = anchor.subtract({ days: 1 });
    return invalid(target) ? null : target;
}

/** Whether a committed endpoint is unavailable or outside the options' bounds (source `isInvalidSelection`). */
export function endpointsInvalid(core: RangeCore, report?: (error: unknown) => void): boolean {
    if (!core.value || core.anchor) return false;
    const unavailable = availability({ opts: core.opts, anchor: null }, report);
    for (const end of [core.value.start, core.value.end]) {
        if (unavailable?.(toCalendar(toCalendarDate(end), core.cal))) return true;
        if ((core.opts.min && end.compare(core.opts.min) < 0) || (core.opts.max && end.compare(core.opts.max) > 0)) return true;
    }
    return false;
}

/** The source `convertValue`: the calendar of the old value (Gregorian if none), its time kept. */
export function convertValue(next: CalendarDate, old: DateValue | undefined): DateValue {
    const converted = toCalendar(next, old?.calendar ?? new GregorianCalendar());
    if (old && 'hour' in old) return old.set(converted) as DateValue;
    return converted;
}

/** The request or change value for an ordered range, each end in the calendar and time of the current value. */
export function proposed(core: Pick<RangeCore, 'value'>, range: Ordered): RangeValue {
    return { start: convertValue(range.start, core.value?.start), end: convertValue(range.end, core.value?.end) };
}

export const isoOf = (value: DateValue): string => value.toString();
export const isoRange = (range: RangeValue | null): { start: string; end: string } | null =>
    range ? { start: isoOf(range.start), end: isoOf(range.end) } : null;

/** The overlay the calendar projects for this snapshot. */
export function buildOverlay(core: RangeCore, report?: (error: unknown) => void): CalendarOverlay {
    const done = committed(core);
    const preview = highlighted(core);
    const invalidEndpoints = endpointsInvalid(core, report);
    const invalid = core.opts.invalid || invalidEndpoints;
    const found = reach(core, availability(core, report));
    const fn = core.opts.isDateUnavailable;
    const anchor = core.anchor;
    const iso = (r: Ordered | null): { start: string; end: string } | null => (r ? { start: r.start.toString(), end: r.end.toString() } : null);
    const guarded = fn
        ? (date: CalendarDate): boolean => {
              try {
                  return Boolean(fn(date, anchor));
              } catch (error: unknown) {
                  report?.(error);
                  return true; // fail closed: a date that could not be checked is unavailable
              }
          }
        : null;
    return {
        highlight: iso(preview),
        committed: iso(done),
        anchor: anchor ? anchor.toString() : null,
        invalid,
        invalidRange: invalid && !anchor ? iso(done) : null,
        min: found?.start ? found.start.toString() : null,
        max: found?.end ? found.end.toString() : null,
        isDateUnavailable: guarded,
        prompt: core.opts.disabled || core.opts.readOnly ? null : anchor ? 'finish' : 'start',
    };
}

export { isSameDay };
