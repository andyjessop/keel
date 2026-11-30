/**
 * `ui-checkbox-group`: a light-DOM wrapper around native
 * `<input type="checkbox" data-ui-part="item">` items and the form family's
 * label, description and error parts. All behaviour lives in
 * `attachCheckboxGroup`; this class supplies attributes, readiness and events.
 * It has no required part, so an empty group is ready.
 */
import {
    attachCheckboxGroup,
    checkboxGroupStructure,
    type CheckboxGroupHandle,
    type CheckboxGroupOptions,
    type ValidationResult,
} from '../behaviours/checkbox-group';
import { emit, register, UiElement } from './base';

export class UiCheckboxGroupElement extends UiElement<CheckboxGroupOptions, CheckboxGroupHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
    } as const;
    static override observedSubtreeAttributes = ['value', 'name', 'checked', 'type', 'form', 'data-ui-validation-behavior', 'data-ui-content'];
    protected readonly family = 'checkbox-group';

    protected partsComplete(): boolean {
        return true;
    }
    protected structure(): readonly unknown[] {
        return checkboxGroupStructure(this);
    }
    protected attachController(options: CheckboxGroupOptions): CheckboxGroupHandle {
        return attachCheckboxGroup(this, options);
    }
    protected eventOptions(): Partial<CheckboxGroupOptions> {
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
    protected override preserve(handle: CheckboxGroupHandle, options: CheckboxGroupOptions): Partial<CheckboxGroupOptions> {
        // A controlled group belongs to its host; an uncontrolled one keeps what the user chose (CG-03).
        return options.value === undefined ? { restoredValue: handle.value } : {};
    }

    /** The accepted array; empty while the element is not attached. */
    get value(): string[] {
        return this.handle?.value ?? [];
    }
    /** The owned item inputs in tree order; empty while not attached. */
    get items(): HTMLInputElement[] {
        return this.handle?.items ?? [];
    }
    /** The displayed validation, or null while not attached. */
    validation(): ValidationResult | null {
        return this.handle?.validation() ?? null;
    }
    /** Focus the first enabled item. A no-op while not attached. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-checkbox-group', UiCheckboxGroupElement);
