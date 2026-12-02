/**
 * `ui-radio-group`: a light-DOM wrapper around native `<input type="radio" data-ui-part="radio">`
 * items sharing one name, plus the form family's label, description and error parts. All behaviour
 * lives in `attachRadioGroup`; this class supplies attributes, readiness and events. It has no
 * required part, so an empty group is ready.
 */
import {
    attachRadioGroup,
    type RadioGroupHandle,
    type RadioGroupOptions,
    radioGroupStructure,
    type ValidationResult,
} from '../behaviours/radio-group';
import { emit, register, UiElement } from './base';

export class UiRadioGroupElement extends UiElement<RadioGroupOptions, RadioGroupHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        orientation: { key: 'orientation', type: { enum: ['vertical', 'horizontal'] } },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
    } as const;
    static override observedSubtreeAttributes = ['value', 'name', 'checked', 'type', 'form', 'data-ui-validation-behavior', 'data-ui-content'];
    protected readonly family = 'radio-group';

    protected partsComplete(): boolean {
        return true;
    }
    protected structure(): readonly unknown[] {
        return radioGroupStructure(this);
    }
    protected attachController(options: RadioGroupOptions): RadioGroupHandle {
        return attachRadioGroup(this, options);
    }
    protected eventOptions(): Partial<RadioGroupOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onPressPhase: (detail, item) => {
                emit(item, 'ui-press', detail);
            },
        };
    }
    protected override preserve(handle: RadioGroupHandle, options: RadioGroupOptions): Partial<RadioGroupOptions> {
        // A controlled group belongs to its host; an uncontrolled one keeps what the user chose (RG-08).
        return options.value === undefined ? { restoredValue: handle.value } : {};
    }

    /** The accepted value, or null while the element is not attached. */
    get value(): string | null {
        return this.handle?.value ?? null;
    }
    /** The owned radio inputs in tree order; empty while not attached. */
    get items(): HTMLInputElement[] {
        return this.handle?.items ?? [];
    }
    /** The displayed validation, or null while not attached. */
    validation(): ValidationResult | null {
        return this.handle?.validation() ?? null;
    }
    /** Focus the checked enabled item, else the first enabled item. A no-op while not attached. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-radio-group', UiRadioGroupElement);
