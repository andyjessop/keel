/**
 * `<ui-slider>`: a light-DOM composite of native range inputs (thumbs) on a
 * track, with an optional fill, output and label. All behaviour lives in
 * `attachSlider`; this class supplies attributes, readiness, structure and
 * events. Its structure is the track, the fill, the output, the label and the
 * thumbs in tree order with their keys, so a change to any of them reattaches.
 */
import { asArray, attachSlider, type SliderChange, type SliderHandle, type SliderOptions, type SliderRequest, scanStructure } from '../behaviours/slider';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiSliderElement extends UiElement<SliderOptions, SliderHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        orientation: { key: 'orientation', type: { enum: ['horizontal', 'vertical'] } },
        'min-value': { key: 'minValue', type: 'number' },
        'max-value': { key: 'maxValue', type: 'number' },
        step: { key: 'step', type: 'number' },
        'fill-offset': { key: 'fillOffset', type: 'number' },
        locale: { key: 'locale', type: 'string' },
    } as const;
    // Host-authored attributes that change part reconciliation. The controller's own writes (min, max,
    // step, value, aria-valuetext, style, data-ui-*) are not observed (conventions section 6).
    static override observedSubtreeAttributes = ['aria-label', 'aria-labelledby', 'aria-describedby', 'aria-details', 'aria-errormessage', 'dir', 'lang'];

    protected readonly family = 'slider';

    protected partsComplete(): boolean {
        // Presence only: invalid keys or markup are reported by the attachment, not by waiting (contract 2.5).
        const tracks = owned<HTMLElement>(this, '[data-ui-part="track"]').length;
        const thumbs = owned<HTMLElement>(this, 'input[data-ui-part="thumb"]').length;
        return tracks === 1 && thumbs > 0;
    }
    protected structure(): readonly unknown[] {
        const scan = scanStructure(this);
        return [scan.track, scan.fill, scan.output, scan.label, ...scan.thumbs, ...scan.keys];
    }
    protected attachController(options: SliderOptions): SliderHandle {
        return attachSlider(this, options);
    }
    protected eventOptions(): Partial<SliderOptions> {
        return {
            onValueRequest: (request: SliderRequest) => emit(this, 'ui-value-request', request),
            onValueChange: (change: SliderChange) => {
                emit(this, 'ui-value-change', change);
            },
            onValueCommit: (commit: SliderChange) => {
                emit(this, 'ui-value-commit', commit);
            },
        };
    }
    protected override preserve(handle: SliderHandle, options: SliderOptions): Partial<SliderOptions> {
        // Uncontrolled accepted values survive a disconnect, keyed by thumb so a reorder keeps identity; a controlled value belongs to its host (contract 7.4).
        if (options.value !== undefined) return {};
        const values = asArray(handle.value) as readonly number[];
        return { restoredValue: Object.fromEntries(handle.keys.map((key, index) => [key, values[index] as number])) };
    }

    /** The accepted value: a number for one thumb, else an array in thumb order. Undefined while not attached. */
    get value(): number | readonly number[] | undefined {
        return this.handle?.value;
    }
    /** The formatted value of the whole channel, or an empty string while not attached. */
    get formattedValue(): string {
        return this.handle?.formattedValue ?? '';
    }
    get pageSize(): number | undefined {
        return this.handle?.pageSize;
    }
    get orientation(): 'horizontal' | 'vertical' | undefined {
        return this.handle?.orientation;
    }
    get disabled(): boolean | undefined {
        return this.handle?.disabled;
    }
}

register('ui-slider', UiSliderElement);
