/**
 * `ui-checkbox`: a light-DOM wrapper around one native
 * `<input type="checkbox" data-ui-part="input">` and the form family's label,
 * description and error parts. All behaviour lives in `attachCheckbox`; this
 * class supplies attributes, readiness and events.
 */
import {
    attachCheckbox,
    checkboxStructure,
    type CheckboxHandle,
    type CheckboxOptions,
    type ValidationResult,
} from '../behaviours/checkbox';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiCheckboxElement extends UiElement<CheckboxOptions, CheckboxHandle> {
    static override attributeOptions = {
        'default-checked': { key: 'defaultChecked', type: 'boolean' },
        indeterminate: { key: 'indeterminate', type: 'boolean' },
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
        grouped: { key: 'grouped', type: 'boolean' },
    } as const;
    static override observedSubtreeAttributes = ['required', 'checked', 'type', 'form', 'data-ui-validation-behavior', 'data-ui-content'];
    protected readonly family = 'checkbox';

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachCheckbox then reports the duplicate.
        return owned(this, '[data-ui-part="input"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return checkboxStructure(this);
    }
    protected attachController(options: CheckboxOptions): CheckboxHandle {
        return attachCheckbox(this, options);
    }
    protected eventOptions(): Partial<CheckboxOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onPressPhase: (detail) => {
                emit(this, 'ui-press', detail);
            },
        };
    }

    /** The accepted boolean; false while the element is not attached. */
    get checked(): boolean {
        return this.handle?.checked ?? false;
    }
    /** The native input part, or null while the element is not attached. */
    get control(): HTMLInputElement | null {
        return this.handle?.control ?? null;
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

register('ui-checkbox', UiCheckboxElement);
