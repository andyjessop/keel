/**
 * `ui-color-field`: a light-DOM wrapper around one native text input
 * (`data-ui-part="input"`), with the form field's label, description and error
 * parts and an optional status part. Without `channel` it edits hex text; with
 * `channel` it edits one channel of `color-space`. All behaviour lives in
 * `attachColorField`; this class supplies attributes, readiness and events.
 */
import {
    attachColorField,
    colorFieldStructure,
    type ColorFieldHandle,
    type ColorFieldOptions,
} from '../behaviours/color-field';
import type { Color } from '../internal/color';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiColorFieldElement extends UiElement<ColorFieldOptions, ColorFieldHandle> {
    static override attributeOptions = {
        'default-value': { key: 'defaultValue', type: 'string' },
        channel: {
            key: 'channel',
            type: { enum: ['red', 'green', 'blue', 'hue', 'saturation', 'lightness', 'brightness', 'alpha'] },
        },
        'color-space': { key: 'colorSpace', type: { enum: ['rgb', 'hsl', 'hsb'] } },
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        'wheel-disabled': { key: 'wheelDisabled', type: 'boolean' },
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
    protected readonly family = 'color-field';

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachColorField then reports the duplicate through the text or number controller.
        return owned(this, '[data-ui-part="input"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return colorFieldStructure(this);
    }
    protected attachController(options: ColorFieldOptions): ColorFieldHandle {
        return attachColorField(this, options);
    }
    protected eventOptions(): Partial<ColorFieldOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onInputRequest: (request) => emit(this, 'ui-input-request', request),
        };
    }

    /** The committed colour, or null for the empty value (also while the element is not attached). */
    get value(): Color | null {
        return this.handle?.value ?? null;
    }
    /** The edit text the user sees. */
    get text(): string {
        return this.handle?.text ?? '';
    }
    /** The displayed validation, or null while not attached. */
    validation() {
        return this.handle?.validation() ?? null;
    }
    /** Focus the input part. A no-op while not attached. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-color-field', UiColorFieldElement);
