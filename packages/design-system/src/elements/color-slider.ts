/**
 * `<ui-color-slider>`: one native range input that adjusts one channel of a colour. All behaviour lives in
 * `attachColorSlider`; this class supplies attributes, readiness, structure and events. Its structure is the
 * track, the thumb, the optional label and the optional output, so a change to any of them reattaches.
 */
import {
    attachColorSlider,
    type ColorSliderChange,
    type ColorSliderCommit,
    type ColorSliderHandle,
    type ColorSliderOptions,
    type ColorSliderRequest,
    COLOR_CHANNELS,
    COLOR_SPACES,
    scanStructure,
} from '../behaviours/color-slider';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiColorSliderElement extends UiElement<ColorSliderOptions, ColorSliderHandle> {
    static override attributeOptions = {
        channel: { key: 'channel', type: { enum: COLOR_CHANNELS } },
        'color-space': { key: 'colorSpace', type: { enum: COLOR_SPACES } },
        value: { key: 'value', type: 'string' },
        'default-value': { key: 'defaultValue', type: 'string' },
        orientation: { key: 'orientation', type: { enum: ['horizontal', 'vertical'] } },
        disabled: { key: 'disabled', type: 'boolean' },
        name: { key: 'name', type: 'string' },
        form: { key: 'form', type: 'string' },
        locale: { key: 'locale', type: 'string' },
    } as const;
    // Host-authored attributes that change how the group is named. The controller's own writes (role, aria-label
    // it composes, min, max, step, value, aria-valuetext, style, data-ui-*) are not observed (conventions section 6).
    static override observedSubtreeAttributes = ['aria-label', 'aria-labelledby', 'aria-describedby', 'dir', 'lang'];

    protected readonly family = 'color-slider';

    protected partsComplete(): boolean {
        // Presence only: invalid markup is reported by the attachment, not by waiting (contract 2.5).
        const tracks = owned<HTMLElement>(this, '[data-ui-part="track"]').length;
        const thumbs = owned<HTMLInputElement>(this, 'input[data-ui-part="thumb"]').length;
        return tracks === 1 && thumbs === 1;
    }
    protected structure(): readonly unknown[] {
        const scan = scanStructure(this);
        return [scan.track, scan.thumb, scan.label, scan.output];
    }
    protected attachController(options: ColorSliderOptions): ColorSliderHandle {
        return attachColorSlider(this, options);
    }
    protected eventOptions(): Partial<ColorSliderOptions> {
        return {
            onValueRequest: (request: ColorSliderRequest) => emit(this, 'ui-value-request', request),
            onValueChange: (change: ColorSliderChange) => {
                emit(this, 'ui-value-change', change);
            },
            onValueCommit: (commit: ColorSliderCommit) => {
                emit(this, 'ui-value-commit', commit);
            },
        };
    }

    /** The accepted colour, or undefined while not attached. */
    get value(): ColorSliderHandle['value'] | undefined {
        return this.handle?.value;
    }
    get defaultValue(): ColorSliderHandle['defaultValue'] | undefined {
        return this.handle?.defaultValue;
    }
    get formattedValue(): string {
        return this.handle?.formattedValue ?? '';
    }
    get dragging(): boolean {
        return this.handle?.dragging ?? false;
    }
    get disabled(): boolean | undefined {
        return this.handle?.disabled;
    }
}

register('ui-color-slider', UiColorSliderElement);
