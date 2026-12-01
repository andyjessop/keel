/**
 * `ui-number-field`: a light-DOM wrapper around one native text input
 * (`data-ui-part="input"`), two optional native stepper buttons
 * (`increment`, `decrement`), an optional group and status part, and the form
 * field's label, description and error parts. All behaviour lives in
 * `attachNumberField`; this class supplies attributes, readiness and events.
 */
import {
    attachNumberField,
    numberFieldStructure,
    type NumberFieldHandle,
    type NumberFieldOptions,
} from '../behaviours/number-field';
import type { ValidationResult } from '../behaviours/text-field';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiNumberFieldElement extends UiElement<NumberFieldOptions, NumberFieldHandle> {
    static override attributeOptions = {
        'default-value': { key: 'defaultValue', type: 'number' },
        'min-value': { key: 'minValue', type: 'number' },
        'max-value': { key: 'maxValue', type: 'number' },
        step: { key: 'step', type: 'number' },
        'commit-behavior': { key: 'commitBehavior', type: { enum: ['snap', 'validate'] } },
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        'wheel-disabled': { key: 'wheelDisabled', type: 'boolean' },
        'increment-label': { key: 'incrementLabel', type: 'string' },
        'decrement-label': { key: 'decrementLabel', type: 'string' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
    } as const;
    static override observedSubtreeAttributes = [
        'required',
        'type',
        'readonly',
        'form',
        'data-ui-validation-behavior',
        'aria-label',
        'aria-labelledby',
    ];
    protected readonly family = 'number-field';

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachNumberField then reports the duplicate.
        return owned(this, '[data-ui-part="input"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return numberFieldStructure(this);
    }
    protected attachController(options: NumberFieldOptions): NumberFieldHandle {
        return attachNumberField(this, options);
    }
    protected eventOptions(): Partial<NumberFieldOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onInputRequest: (request) => emit(this, 'ui-input-request', request),
        };
    }

    /** The committed number, NaN when empty or while the element is not attached. */
    get value(): number {
        return this.handle?.value ?? NaN;
    }
    /** The edit text the user sees. */
    get text(): string {
        return this.handle?.text ?? '';
    }
    /** The displayed validation, or null while not attached. */
    validation(): ValidationResult | null {
        return this.handle?.validation() ?? null;
    }
    /** Focus the input part. A no-op while not attached. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-number-field', UiNumberFieldElement);
