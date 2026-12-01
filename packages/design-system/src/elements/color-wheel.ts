/**
 * `<ui-color-wheel>`: hue adjustment on a circular track. All behaviour lives in
 * `attachColorWheel`; this class supplies attributes, readiness, structure and events.
 * Its structure is the track, the thumb and the range input, so a change to any of
 * them reattaches. The ring's two radii are required attributes, and a missing or
 * invalid radius leaves the element unready and reports the error.
 */
import {
    attachColorWheel,
    type ColorWheelChange,
    type ColorWheelCommit,
    type ColorWheelHandle,
    type ColorWheelOptions,
    type ColorWheelRequest,
    scanStructure,
} from '../behaviours/color-wheel';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiColorWheelElement extends UiElement<ColorWheelOptions, ColorWheelHandle> {
    static override attributeOptions = {
        value: { key: 'value', type: 'string' },
        'default-value': { key: 'defaultValue', type: 'string' },
        'outer-radius': { key: 'outerRadius', type: 'number' },
        'inner-radius': { key: 'innerRadius', type: 'number' },
        disabled: { key: 'disabled', type: 'boolean' },
        name: { key: 'name', type: 'string' },
        form: { key: 'form', type: 'string' },
        locale: { key: 'locale', type: 'string' },
    } as const;
    // Host-authored attributes that change how the input's label composes (conventions section 6, CI-4). The
    // controller never writes these on the root, so observing them cannot loop.
    static override observedSubtreeAttributes = ['aria-label', 'aria-labelledby', 'lang'];

    protected readonly family = 'color-wheel';

    protected partsComplete(): boolean {
        // Presence only: invalid markup is reported by the attachment, not by waiting (contract 2.5).
        const tracks = owned<HTMLElement>(this, '[data-ui-part="track"]').length;
        const thumbs = owned<HTMLElement>(this, '[data-ui-part="thumb"]').length;
        const inputs = owned<HTMLInputElement>(this, 'input[data-ui-part="input"]').length;
        return tracks === 1 && thumbs === 1 && inputs === 1;
    }
    protected structure(): readonly unknown[] {
        const scan = scanStructure(this);
        return [scan.track, scan.thumb, scan.input];
    }
    protected attachController(options: ColorWheelOptions): ColorWheelHandle {
        return attachColorWheel(this, options);
    }
    protected eventOptions(): Partial<ColorWheelOptions> {
        return {
            onValueRequest: (request: ColorWheelRequest) => emit(this, 'ui-value-request', request),
            onValueChange: (change: ColorWheelChange) => {
                emit(this, 'ui-value-change', change);
            },
            onValueCommit: (commit: ColorWheelCommit) => {
                emit(this, 'ui-value-commit', commit);
            },
        };
    }

    /** The accepted colour, or undefined while not attached. */
    get value(): ColorWheelHandle['value'] | undefined {
        return this.handle?.value;
    }
    get defaultValue(): ColorWheelHandle['defaultValue'] | undefined {
        return this.handle?.defaultValue;
    }
    get dragging(): boolean {
        return this.handle?.dragging ?? false;
    }
    get disabled(): boolean | undefined {
        return this.handle?.disabled;
    }
}

register('ui-color-wheel', UiColorWheelElement);
