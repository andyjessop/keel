/**
 * `<ui-color-area>`: a two-dimensional colour editor. All behaviour lives in
 * `attachColorArea`; this class supplies attributes, readiness, structure and
 * events. Its structure is the area, the thumb and the two channel inputs, so a
 * change to any of them reattaches.
 */
import { attachColorArea, type ColorAreaHandle, type ColorAreaOptions, type ColorAreaChange, type ColorAreaCommit, type ColorAreaRequest, scanStructure, COLOR_CHANNELS, COLOR_SPACES } from '../behaviours/color-area';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiColorAreaElement extends UiElement<ColorAreaOptions, ColorAreaHandle> {
    static override attributeOptions = {
        value: { key: 'value', type: 'string' },
        'default-value': { key: 'defaultValue', type: 'string' },
        'color-space': { key: 'colorSpace', type: { enum: COLOR_SPACES } },
        'x-channel': { key: 'xChannel', type: { enum: COLOR_CHANNELS } },
        'y-channel': { key: 'yChannel', type: { enum: COLOR_CHANNELS } },
        'x-name': { key: 'xName', type: 'string' },
        'y-name': { key: 'yName', type: 'string' },
        form: { key: 'form', type: 'string' },
        disabled: { key: 'disabled', type: 'boolean' },
        locale: { key: 'locale', type: 'string' },
    } as const;
    // Host-authored attributes that change how labels compose. The controller's own writes
    // (role, tabindex, aria-hidden, aria-label on the inputs, style, data-ui-*) are not observed (conventions section 6).
    static override observedSubtreeAttributes = ['aria-label', 'aria-labelledby', 'aria-describedby', 'aria-details', 'dir', 'lang'];

    protected readonly family = 'color-area';

    protected partsComplete(): boolean {
        // Presence only: invalid markup is reported by the attachment, not by waiting (contract 2.5).
        const areas = owned<HTMLElement>(this, '[data-ui-part="area"]').length;
        const thumbs = owned<HTMLElement>(this, '[data-ui-part="thumb"]').length;
        const xs = owned<HTMLInputElement>(this, 'input[data-ui-part="x-input"]').length;
        const ys = owned<HTMLInputElement>(this, 'input[data-ui-part="y-input"]').length;
        return areas === 1 && thumbs === 1 && xs === 1 && ys === 1;
    }
    protected structure(): readonly unknown[] {
        const scan = scanStructure(this);
        return [scan.area, scan.thumb, scan.xInput, scan.yInput];
    }
    protected attachController(options: ColorAreaOptions): ColorAreaHandle {
        return attachColorArea(this, options);
    }
    protected eventOptions(): Partial<ColorAreaOptions> {
        return {
            onValueRequest: (request: ColorAreaRequest) => emit(this, 'ui-value-request', request),
            onValueChange: (change: ColorAreaChange) => {
                emit(this, 'ui-value-change', change);
            },
            onValueCommit: (commit: ColorAreaCommit) => {
                emit(this, 'ui-value-commit', commit);
            },
        };
    }

    /** The accepted colour, or undefined while not attached. */
    get value(): ColorAreaHandle['value'] | undefined {
        return this.handle?.value;
    }
    get defaultValue(): ColorAreaHandle['defaultValue'] | undefined {
        return this.handle?.defaultValue;
    }
    get dragging(): boolean {
        return this.handle?.dragging ?? false;
    }
    get disabled(): boolean | undefined {
        return this.handle?.disabled;
    }
}

register('ui-color-area', UiColorAreaElement);
