import { attachColorSwatch, type ColorSwatchHandle, type ColorSwatchOptions } from '../behaviours/color-swatch';
import type { Color } from '../internal/color';
import { owned } from '../internal/controller';
import { register, UiElement } from './base';

/**
 * `<ui-color-swatch>`: the element is the swatch. It carries `role="img"` and
 * an accessible name made from its colour, and exposes the colour to the host
 * through `--ui-color-swatch-color` and the optional SVG `data-ui-part="paint"`
 * part. It dispatches no events and has no value or form behaviour.
 */
export class UiColorSwatchElement extends UiElement<ColorSwatchOptions, ColorSwatchHandle> {
    static override attributeOptions = {
        color: { key: 'color', type: 'string' },
        'color-name': { key: 'colorName', type: 'string' },
    } as const;
    // `aria-label` and `aria-labelledby` are host input as well as controller
    // output (contract amendment A-4); `color` lets a corrected value retry a
    // failed attachment; `lang` re-resolves the language of the name.
    static override observedSubtreeAttributes = ['color', 'aria-label', 'aria-labelledby', 'lang'];

    protected readonly family = 'color-swatch';

    protected partsComplete(): boolean {
        return true;
    }
    protected structure(): readonly unknown[] {
        return owned(this, '[data-ui-part="paint"]');
    }
    protected attachController(options: ColorSwatchOptions): ColorSwatchHandle {
        return attachColorSwatch(this, options);
    }
    protected eventOptions(): Partial<ColorSwatchOptions> {
        return {};
    }

    /** The accepted colour; undefined while the element is not attached. */
    get color(): Color | undefined {
        return this.handle?.color;
    }
    get cssColor(): string | undefined {
        return this.handle?.cssColor;
    }
    get resolvedName(): string | undefined {
        return this.handle?.resolvedName;
    }
    get accessibleLabel(): string | undefined {
        return this.handle?.accessibleLabel;
    }
}

register('ui-color-swatch', UiColorSwatchElement);
