/**
 * `ui-date-range-picker`: a light-DOM wrapper around the date range picker. All behaviour lives in
 * `attachDateRangePicker`; this class maps attributes to options, callbacks to DOM events and commands to
 * the handle. The range value is structured, so it is an option only (no value attribute). It composes the
 * two date fields and the range calendar itself, so it must not be given `ui-date-field` or `ui-range-calendar`
 * children that attach themselves.
 */
import {
    attachDateRangePicker,
    type DateRangePickerHandle,
    type DateRangePickerOpenRequest,
    type DateRangePickerOptions,
    type DateRangePickerRefresh,
    type DateRangePickerViewChange,
    dateRangePickerPartsComplete,
    type DateRangeValueChange,
    type DateRangeValueRequest,
} from '../behaviours/date-range-picker';
import type { RangeValue } from '../behaviours/date-range-picker/model';
import { emit, register, UiElement } from './base';

export class UiDateRangePickerElement extends UiElement<DateRangePickerOptions, DateRangePickerHandle> {
    static override attributeOptions = {
        'default-open': { key: 'defaultOpen', type: 'boolean' },
        'close-on-select': { key: 'shouldCloseOnSelect', type: 'boolean' },
        'placeholder-value': { key: 'placeholderValue', type: 'string' },
        'min-value': { key: 'minValue', type: 'string' },
        'max-value': { key: 'maxValue', type: 'string' },
        'allows-non-contiguous-ranges': { key: 'allowsNonContiguousRanges', type: 'boolean' },
        'calendar-commit-behavior': { key: 'calendarCommitBehavior', type: { enum: ['clear', 'reset', 'select'] } },
        granularity: { key: 'granularity', type: { enum: ['day', 'hour', 'minute', 'second'] } },
        'hour-cycle': { key: 'hourCycle', type: 'number' },
        'hide-time-zone': { key: 'hideTimeZone', type: 'boolean' },
        'should-force-leading-zeros': { key: 'shouldForceLeadingZeros', type: 'boolean' },
        'page-behavior': { key: 'pageBehavior', type: { enum: ['single', 'visible'] } },
        'first-day-of-week': { key: 'firstDayOfWeek', type: { enum: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] } },
        locale: { key: 'locale', type: 'string' },
        'time-zone': { key: 'timeZone', type: 'string' },
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        invalid: { key: 'invalid', type: 'boolean' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
        'generate-parts': { key: 'generateParts', type: 'boolean' },
    } as const;
    static override observedSubtreeAttributes = ['lang', 'dir'];
    protected readonly family = 'date-range-picker';

    protected partsComplete(): boolean {
        return dateRangePickerPartsComplete(this);
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: DateRangePickerOptions): DateRangePickerHandle {
        return attachDateRangePicker(this, options);
    }
    protected eventOptions(): Partial<DateRangePickerOptions> {
        return {
            onValueRequest: (request: DateRangeValueRequest) => emit(this, 'ui-value-request', request),
            onValueChange: (change: DateRangeValueChange) => {
                emit(this, 'ui-value-change', change);
            },
            onOpenRequest: (request: DateRangePickerOpenRequest) => emit(this, 'ui-open-request', request),
            onOpenChange: (open: boolean) => {
                emit(this, 'ui-open-change', { open });
            },
            onViewChange: (change: DateRangePickerViewChange) => {
                emit(this, 'ui-view-change', change);
            },
        };
    }
    /** An uncontrolled committed range (and its reset baseline) survives disconnect and reconnect. */
    protected override preserve(handle: DateRangePickerHandle, options: DateRangePickerOptions): Partial<DateRangePickerOptions> {
        if (options.value !== undefined) return {};
        const value = handle.value;
        return { defaultValue: value ? { start: value.start, end: value.end } : null };
    }

    /** The committed range, or null while not attached or while incomplete. */
    get value(): RangeValue | null {
        return this.handle?.value ?? null;
    }
    /** Actual visibility of the popup. */
    get open(): boolean {
        return this.handle?.open ?? false;
    }
    /** Open the popup from a command. */
    show(invoker?: HTMLElement): void {
        this.handle?.show(invoker);
    }
    /** Close the popup. */
    hide(): void {
        this.handle?.hide();
    }
    /** Acknowledge a child's rendered descriptor: `refresh({ viewRevision, part })`. */
    override refresh(argument?: DateRangePickerRefresh): void {
        super.refresh(argument);
    }
    /** Move focus to the first editable segment of the start field. */
    override focus(_options?: FocusOptions): void {
        this.handle?.focus();
    }
}

register('ui-date-range-picker', UiDateRangePickerElement);
