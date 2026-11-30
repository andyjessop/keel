/**
 * `ui-calendar`: a light-DOM wrapper around the calendar's grid, heading,
 * paging buttons and pickers. All behaviour lives in `attachCalendar`; this
 * class supplies attributes, readiness, events and the family commands.
 */
import { attachCalendar, type CalendarHandle, type CalendarOptions, type ViewChange } from '../behaviours/calendar';
import { owned } from '../internal/controller';
import type { DateValue } from '../internal/date';
import { emit, register, UiElement } from './base';

export class UiCalendarElement extends UiElement<CalendarOptions, CalendarHandle> {
    static override attributeOptions = {
        'selection-mode': { key: 'selectionMode', type: { enum: ['single', 'multiple'] } },
        'default-value': { key: 'defaultValue', type: 'string' },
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
    protected readonly family = 'calendar';

    protected partsComplete(): boolean {
        return owned(this, '[data-ui-part="grid"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: CalendarOptions): CalendarHandle {
        return attachCalendar(this, options);
    }
    protected eventOptions(): Partial<CalendarOptions> {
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
    protected override preserve(handle: CalendarHandle, options: CalendarOptions): Partial<CalendarOptions> {
        const kept: Partial<CalendarOptions> = {};
        if (options.value === undefined) kept.defaultValue = handle.value as CalendarOptions['defaultValue'];
        if (options.focusedValue === undefined) kept.defaultFocusedValue = handle.focusedValue;
        return kept;
    }

    /** The current descriptor and revision, or null while not attached. */
    get view(): ViewChange | null {
        return this.handle?.view() ?? null;
    }
    /** The accepted selection (a date or null; an array in multiple mode), or null while not attached. */
    get value(): DateValue | readonly DateValue[] | null {
        return this.handle?.value ?? null;
    }
    /** The accepted focused date, or null while not attached. */
    get focusedValue(): ReturnType<() => CalendarHandle['focusedValue']> | null {
        return this.handle?.focusedValue ?? null;
    }
    /** Move DOM focus to the focused date once it is rendered. A no-op while not attached. */
    override focus(_options?: FocusOptions): void {
        this.handle?.focus();
    }
}

register('ui-calendar', UiCalendarElement);
