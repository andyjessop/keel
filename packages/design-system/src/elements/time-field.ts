/**
 * `ui-time-field`: a light-DOM wrapper around the time editor. The behaviour lives in `attachTimeField`
 * (which reuses date-field's segmented editor); this class supplies attributes, readiness, events and the
 * family commands.
 */
import { attachTimeField, type TimeFieldHandle, type TimeFieldOptions, type TimeInputRequest, type TimeValueChange, type TimeValueRequest, type ViewChange } from '../behaviours/time-field';
import { owned } from '../internal/controller';
import type { TimeValue } from '../internal/date';
import { emit, register, UiElement } from './base';

export class UiTimeFieldElement extends UiElement<TimeFieldOptions, TimeFieldHandle> {
    static override attributeOptions = {
        'default-value': { key: 'defaultValue', type: 'string' },
        'placeholder-value': { key: 'placeholderValue', type: 'string' },
        'min-value': { key: 'minValue', type: 'string' },
        'max-value': { key: 'maxValue', type: 'string' },
        granularity: { key: 'granularity', type: { enum: ['hour', 'minute', 'second'] } },
        'hour-cycle': { key: 'hourCycle', type: 'number' },
        'hide-time-zone': { key: 'hideTimeZone', type: 'boolean' },
        'should-force-leading-zeros': { key: 'shouldForceLeadingZeros', type: 'boolean' },
        locale: { key: 'locale', type: 'string' },
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        invalid: { key: 'invalid', type: 'boolean' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
        'generate-parts': { key: 'generateParts', type: 'boolean' },
    } as const;
    static override observedSubtreeAttributes = ['lang', 'dir'];
    protected readonly family = 'time-field';

    protected partsComplete(): boolean {
        return owned(this, '[data-ui-part="input"]').length > 0 && owned(this, '[data-ui-part="value"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: TimeFieldOptions): TimeFieldHandle {
        return attachTimeField(this, options);
    }
    protected eventOptions(): Partial<TimeFieldOptions> {
        return {
            onValueRequest: (request: TimeValueRequest) => emit(this, 'ui-value-request', request),
            onInputRequest: (request: TimeInputRequest) => emit(this, 'ui-input-request', request),
            onValueChange: (change: TimeValueChange) => {
                emit(this, 'ui-value-change', change);
            },
            onViewChange: (change: ViewChange) => {
                emit(this, 'ui-view-change', change);
            },
        };
    }
    protected override preserve(handle: TimeFieldHandle, options: TimeFieldOptions): Partial<TimeFieldOptions> {
        const kept: Partial<TimeFieldOptions> = {};
        if (options.value === undefined) kept.defaultValue = handle.value as TimeValue | null;
        return kept;
    }

    /** The current view descriptor, or null while not attached. */
    get view(): ViewChange | null {
        return this.handle?.view ?? null;
    }
    /** The accepted public value, or null while not attached. */
    get value(): TimeValue | null {
        return this.handle?.value ?? null;
    }
    /** Move focus to the first editable segment. A no-op while not attached. */
    override focus(_options?: FocusOptions): void {
        this.handle?.focus();
    }
}

register('ui-time-field', UiTimeFieldElement);
