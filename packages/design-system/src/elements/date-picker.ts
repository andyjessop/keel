/**
 * `ui-date-picker`: a light-DOM wrapper around the date picker. All behaviour lives in
 * `attachDatePicker`; this class maps attributes to options, callbacks to DOM events and
 * commands to the handle. It composes the date field and the calendar itself, so it must not
 * be given `ui-date-field` or `ui-calendar` children that attach themselves (contract, section 2).
 */
import {
    attachDatePicker,
    type DatePickerHandle,
    type DatePickerOptions,
    datePickerPartsComplete,
    type DatePickerValueChange,
    type DatePickerValueRequest,
    type DatePickerViewChange,
    type DatePickerRefresh,
    type DatePickerOpenRequest,
} from '../behaviours/date-picker';
import type { DateValue } from '../internal/date';
import { emit, register, UiElement } from './base';

export class UiDatePickerElement extends UiElement<DatePickerOptions, DatePickerHandle> {
    static override attributeOptions = {
        'default-value': { key: 'defaultValue', type: 'string' },
        'default-open': { key: 'defaultOpen', type: 'boolean' },
        'close-on-select': { key: 'shouldCloseOnSelect', type: 'boolean' },
        'placeholder-value': { key: 'placeholderValue', type: 'string' },
        'min-value': { key: 'minValue', type: 'string' },
        'max-value': { key: 'maxValue', type: 'string' },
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
    protected readonly family = 'date-picker';

    protected partsComplete(): boolean {
        return datePickerPartsComplete(this);
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: DatePickerOptions): DatePickerHandle {
        return attachDatePicker(this, options);
    }
    protected eventOptions(): Partial<DatePickerOptions> {
        return {
            onValueRequest: (request: DatePickerValueRequest) => emit(this, 'ui-value-request', request),
            onValueChange: (change: DatePickerValueChange) => {
                emit(this, 'ui-value-change', change);
            },
            onOpenRequest: (request: DatePickerOpenRequest) => emit(this, 'ui-open-request', request),
            onOpenChange: (open: boolean) => {
                emit(this, 'ui-open-change', { open });
            },
            onViewChange: (change: DatePickerViewChange) => {
                emit(this, 'ui-view-change', change);
            },
        };
    }
    /** An uncontrolled committed value (and its reset baseline) survives disconnect and reconnect. */
    protected override preserve(handle: DatePickerHandle, options: DatePickerOptions): Partial<DatePickerOptions> {
        if (options.value !== undefined) return {};
        return { defaultValue: handle.value };
    }

    /** The committed value, or null while not attached. */
    get value(): DateValue | null {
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
    override refresh(argument?: DatePickerRefresh): void {
        super.refresh(argument);
    }
    /** Move focus to the first editable segment. */
    override focus(_options?: FocusOptions): void {
        this.handle?.focus();
    }
}

register('ui-date-picker', UiDatePickerElement);
