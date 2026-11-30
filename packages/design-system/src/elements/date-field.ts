/**
 * `ui-date-field`: a light-DOM wrapper around the segmented date editor. All
 * behaviour lives in `attachDateField`; this class supplies attributes,
 * readiness, events and the family commands.
 */
import { attachDateField, type DateFieldHandle, type DateFieldOptions, type InputRequest, type ValueChange, type ValueRequest, type ViewChange } from '../behaviours/date-field';
import { owned } from '../internal/controller';
import type { DateValue } from '../internal/date';
import { emit, register, UiElement } from './base';

export class UiDateFieldElement extends UiElement<DateFieldOptions, DateFieldHandle> {
    static override attributeOptions = {
        'default-value': { key: 'defaultValue', type: 'string' },
        'min-value': { key: 'minValue', type: 'string' },
        'max-value': { key: 'maxValue', type: 'string' },
        granularity: { key: 'granularity', type: { enum: ['day', 'hour', 'minute', 'second'] } },
        'hour-cycle': { key: 'hourCycle', type: 'number' },
        'hide-time-zone': { key: 'hideTimeZone', type: 'boolean' },
        'should-force-leading-zeros': { key: 'shouldForceLeadingZeros', type: 'boolean' },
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
    protected readonly family = 'date-field';

    protected partsComplete(): boolean {
        return owned(this, '[data-ui-part="input"]').length > 0 && owned(this, '[data-ui-part="value"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: DateFieldOptions): DateFieldHandle {
        return attachDateField(this, options);
    }
    protected eventOptions(): Partial<DateFieldOptions> {
        return {
            onValueRequest: (request: ValueRequest) => emit(this, 'ui-value-request', request),
            onInputRequest: (request: InputRequest) => emit(this, 'ui-input-request', request),
            onValueChange: (change: ValueChange) => {
                emit(this, 'ui-value-change', change);
            },
            onViewChange: (change: ViewChange) => {
                emit(this, 'ui-view-change', change);
            },
        };
    }
    protected override preserve(handle: DateFieldHandle, options: DateFieldOptions): Partial<DateFieldOptions> {
        const kept: Partial<DateFieldOptions> = {};
        if (options.value === undefined) kept.defaultValue = handle.value as DateValue | null;
        return kept;
    }

    /** The current view descriptor, or null while not attached. */
    get view(): ViewChange | null {
        return this.handle?.view ?? null;
    }
    /** The committed value, or null while not attached. */
    get value(): DateValue | null {
        return this.handle?.value ?? null;
    }
    /** Move focus to the first editable segment. A no-op while not attached. */
    override focus(_options?: FocusOptions): void {
        this.handle?.focus();
    }
}

register('ui-date-field', UiDateFieldElement);
