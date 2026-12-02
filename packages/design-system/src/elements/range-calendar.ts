/**
 * `ui-range-calendar`: a light-DOM wrapper around the calendar's grid, heading,
 * paging buttons and pickers that selects one `{start, end}` range. All
 * behaviour lives in `attachRangeCalendar`; this class supplies attributes,
 * readiness, events and the readouts.
 */
import {
    attachRangeCalendar,
    type RangeCalendarHandle,
    type RangeCalendarOptions,
    type RangeValue,
} from '../behaviours/range-calendar';
import type { ViewChange } from '../behaviours/calendar';
import { owned } from '../internal/controller';
import type { CalendarDate } from '../internal/date';
import { emit, register, UiElement } from './base';

export class UiRangeCalendarElement extends UiElement<RangeCalendarOptions, RangeCalendarHandle> {
    static override attributeOptions = {
        'commit-behavior': { key: 'commitBehavior', type: { enum: ['clear', 'reset', 'select'] } },
        'allows-non-contiguous-ranges': { key: 'allowsNonContiguousRanges', type: 'boolean' },
        'default-focused-value': { key: 'defaultFocusedValue', type: 'string' },
        'min-value': { key: 'minValue', type: 'string' },
        'max-value': { key: 'maxValue', type: 'string' },
        'page-behavior': { key: 'pageBehavior', type: { enum: ['single', 'visible'] } },
        'selection-alignment': { key: 'selectionAlignment', type: { enum: ['start', 'center', 'end'] } },
        'first-day-of-week': { key: 'firstDayOfWeek', type: { enum: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] } },
        'weeks-in-month': { key: 'weeksInMonth', type: 'number' },
        'weekday-style': { key: 'weekdayStyle', type: { enum: ['narrow', 'short', 'long'] } },
        'visible-years': { key: 'visibleYears', type: 'number' },
        locale: { key: 'locale', type: 'string' },
        'time-zone': { key: 'timeZone', type: 'string' },
        disabled: { key: 'disabled', type: 'boolean' },
        'read-only': { key: 'readOnly', type: 'boolean' },
        invalid: { key: 'invalid', type: 'boolean' },
        'auto-focus': { key: 'autoFocus', type: 'boolean' },
        'generate-parts': { key: 'generateParts', type: 'boolean' },
    } as const;
    static override observedSubtreeAttributes = ['lang', 'dir'];
    protected readonly family = 'range-calendar';

    protected partsComplete(): boolean {
        return owned(this, '[data-ui-part="grid"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: RangeCalendarOptions): RangeCalendarHandle {
        return attachRangeCalendar(this, options);
    }
    protected eventOptions(): Partial<RangeCalendarOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onFocusRequest: (request) => emit(this, 'ui-focus-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onViewChange: (change) => {
                emit(this, 'ui-view-change', change);
            },
        };
    }
    protected override preserve(handle: RangeCalendarHandle, options: RangeCalendarOptions): Partial<RangeCalendarOptions> {
        const kept: Partial<RangeCalendarOptions> = {};
        if (options.value === undefined) kept.defaultValue = handle.value;
        if (options.focusedValue === undefined) kept.defaultFocusedValue = handle.focusedValue;
        return kept;
    }

    /** The calendar's descriptor (with `selection`) and revision, or null while not attached. */
    get view(): ViewChange | null {
        return this.handle?.view() ?? null;
    }
    /** The accepted range, or null (also while not attached). */
    get value(): RangeValue | null {
        return this.handle?.value ?? null;
    }
    get focusedValue(): CalendarDate | null {
        return this.handle?.focusedValue ?? null;
    }
    /** The anchor while the end is being chosen, else null. */
    get anchorValue(): CalendarDate | null {
        return this.handle?.anchorValue ?? null;
    }
    get highlightedRange(): { start: CalendarDate; end: CalendarDate } | null {
        return this.handle?.highlightedRange ?? null;
    }
    override focus(_options?: FocusOptions): void {
        this.handle?.focus();
    }
}

register('ui-range-calendar', UiRangeCalendarElement);
