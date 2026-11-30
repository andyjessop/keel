import { attachTooltip, hasFocusableContent, PLACEMENTS, TRIGGER_MODES, type TooltipHandle, type TooltipOptions } from '../behaviours/tooltip';
import { owned } from '../internal/controller';
import { emit } from '../internal/events';
import { register, UiElement } from './base';

/**
 * `<ui-tooltip>`: a thin light-DOM adapter around `attachTooltip`. Parts are
 * `trigger`, `popup` and an optional `arrow`. Structured options (functions,
 * elements) and `open` are properties only.
 */
export class TooltipElement extends UiElement<TooltipOptions, TooltipHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        'default-open': { key: 'defaultOpen', type: 'boolean' },
        delay: { key: 'delay', type: 'number' },
        'close-delay': { key: 'closeDelay', type: 'number' },
        trigger: { key: 'trigger', type: { enum: TRIGGER_MODES } },
        placement: { key: 'placement', type: { enum: PLACEMENTS } },
        offset: { key: 'offset', type: 'number' },
        'cross-offset': { key: 'crossOffset', type: 'number' },
        'container-padding': { key: 'containerPadding', type: 'number' },
        'arrow-boundary-offset': { key: 'arrowBoundaryOffset', type: 'number' },
    } as const;
    static override observedSubtreeAttributes = ['aria-describedby', 'tabindex', 'href', 'contenteditable'];

    protected readonly family = 'tooltip';

    private partOf(name: string): HTMLElement | null {
        return owned(this, `[data-ui-part="${name}"]`)[0] ?? null;
    }
    protected partsComplete(): boolean {
        return !!this.partOf('trigger') && !!this.partOf('popup');
    }
    protected structure(): readonly unknown[] {
        const popup = this.partOf('popup');
        return [this.partOf('trigger'), popup, this.partOf('arrow'), popup ? hasFocusableContent(popup) : false];
    }
    protected attachController(options: TooltipOptions): TooltipHandle {
        return attachTooltip(this, options);
    }
    protected eventOptions(): Partial<TooltipOptions> {
        return {
            onOpenChange: (open) => {
                emit(this, 'ui-open-change', { open });
            },
            onOpenRequest: (request) => emit(this, 'ui-open-request', request),
        };
    }

    show(): void {
        this.handle?.show();
    }
    hide(): void {
        this.handle?.hide();
    }
}

register('ui-tooltip', TooltipElement);
