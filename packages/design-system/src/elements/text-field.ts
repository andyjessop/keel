/**
 * `ui-text-field`: a light-DOM wrapper around one native
 * `<input data-ui-part="input">` or `<textarea data-ui-part="input">` and the
 * form family's label, description and error parts. All behaviour lives in
 * `attachTextField`; this class supplies attributes, readiness and events.
 */
import {
    attachTextField,
    textFieldStructure,
    type TextFieldHandle,
    type TextFieldOptions,
    type ProposeReason,
    type ValidationResult,
} from '../behaviours/text-field';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiTextFieldElement extends UiElement<TextFieldOptions, TextFieldHandle> {
    static override attributeOptions = {
        'default-value': { key: 'defaultValue', type: 'string' },
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
    } as const;
    static override observedSubtreeAttributes = [
        'required',
        'pattern',
        'minlength',
        'maxlength',
        'type',
        'readonly',
        'form',
        'data-ui-validation-behavior',
        'data-ui-content',
    ];
    protected readonly family = 'text-field';

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachTextField then reports the duplicate.
        return owned(this, '[data-ui-part="input"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return textFieldStructure(this);
    }
    protected attachController(options: TextFieldOptions): TextFieldHandle {
        return attachTextField(this, options);
    }
    protected eventOptions(): Partial<TextFieldOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
        };
    }

    /** The committed string; empty while the element is not attached. */
    get value(): string {
        return this.handle?.value ?? '';
    }
    /** True while an IME composition is in progress. */
    get composing(): boolean {
        return this.handle?.composing ?? false;
    }
    /** The displayed validation, or null while not attached. */
    validation(): ValidationResult | null {
        return this.handle?.validation() ?? null;
    }
    /** Propose a value as if the user had produced it. A no-op while not attached. */
    propose(value: string, reason?: ProposeReason): void {
        this.handle?.propose(value, reason);
    }
    /** Focus the input part. A no-op while not attached. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-text-field', UiTextFieldElement);
