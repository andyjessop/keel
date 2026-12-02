import {
    attachColorSwatchPicker,
    type ColorSwatchPickerHandle,
    type ColorSwatchPickerLayout,
    type ColorSwatchPickerOptions,
} from '../behaviours/color-swatch-picker';
import type { Color } from '../internal/color';
import { emit, register, UiElement } from './base';

/**
 * `<ui-color-swatch-picker>`: the thin light-DOM adapter around the picker
 * controller. Items are `[data-ui-part="item"]` children with a `data-color`;
 * the controller and the listbox do the rest. Two events leave the element:
 * `ui-value-request` (cancelable, before a change) and `ui-value-change`
 * (after an accepted change in uncontrolled mode).
 */
export class ColorSwatchPickerElement extends UiElement<ColorSwatchPickerOptions, ColorSwatchPickerHandle> {
    static override attributeOptions = {
        value: { key: 'value', type: 'string' },
        'default-value': { key: 'defaultValue', type: 'string' },
        layout: { key: 'layout', type: { enum: ['grid', 'stack'] } },
    } as const;
    // Item colours and names, and the item text the listbox reads, all change the collection.
    static override observedSubtreeAttributes = ['data-color', 'aria-label', 'aria-labelledby', 'data-ui-text', 'aria-disabled', 'data-ui-disabled', 'hidden', 'lang'];

    protected readonly family = 'color-swatch-picker';

    /** There is no required part: an empty picker is ready and has no selection. */
    protected partsComplete(): boolean {
        return true;
    }
    protected structure(): readonly unknown[] {
        return [];
    }
    protected attachController(options: ColorSwatchPickerOptions): ColorSwatchPickerHandle {
        return attachColorSwatchPicker(this, options);
    }
    protected eventOptions(): Partial<ColorSwatchPickerOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
        };
    }
    /** An uncontrolled colour survives disconnect and reconnect. */
    protected override preserve(handle: ColorSwatchPickerHandle, options: ColorSwatchPickerOptions): Partial<ColorSwatchPickerOptions> {
        return options.value === undefined ? { defaultValue: handle.value } : {};
    }

    /** The accepted colour; undefined while the element is not attached. */
    get value(): Color | undefined {
        return this.handle?.value;
    }
    get layout(): ColorSwatchPickerLayout | undefined {
        return this.handle?.layout;
    }
}

register('ui-color-swatch-picker', ColorSwatchPickerElement);
