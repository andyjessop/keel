/**
 * `<ui-color-picker>`: a host boundary around colour editors. It has no parts of
 * its own, so it draws nothing and has no structure to reattach. All behaviour
 * lives in `attachColorPicker`; this class supplies attributes, readiness and events.
 */
import { attachColorPicker, type ColorPickerChange, type ColorPickerHandle, type ColorPickerOptions, type ColorPickerRequest } from '../behaviours/color-picker';
import { emit, register, UiElement } from './base';

export class UiColorPickerElement extends UiElement<ColorPickerOptions, ColorPickerHandle> {
    static override attributeOptions = {
        value: { key: 'value', type: 'string' },
        'default-value': { key: 'defaultValue', type: 'string' },
    } as const;

    protected readonly family = 'color-picker';

    protected partsComplete(): boolean {
        // The picker owns no parts. Its children are checked by their own elements.
        return true;
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: ColorPickerOptions): ColorPickerHandle {
        return attachColorPicker(this, options);
    }
    protected eventOptions(): Partial<ColorPickerOptions> {
        return {
            onValueRequest: (request: ColorPickerRequest) => emit(this, 'ui-value-request', request),
            onValueChange: (change: ColorPickerChange) => {
                emit(this, 'ui-value-change', change);
            },
        };
    }
    /** An uncontrolled picker keeps its accepted colour across disconnect and reconnect. */
    protected preserve(handle: ColorPickerHandle, options: ColorPickerOptions): Partial<ColorPickerOptions> {
        return options.value === undefined ? { defaultValue: handle.value } : {};
    }

    /** The accepted colour, or undefined while not attached. */
    get value(): ColorPickerHandle['value'] | undefined {
        return this.handle?.value;
    }
    get defaultValue(): ColorPickerHandle['defaultValue'] | undefined {
        return this.handle?.defaultValue;
    }
    get controlled(): boolean {
        return this.handle?.controlled ?? false;
    }
}

register('ui-color-picker', UiColorPickerElement);
