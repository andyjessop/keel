import { attachPreviewTrigger, PLACEMENTS, type PreviewTriggerHandle, type PreviewTriggerOptions } from '../behaviours/preview-trigger';
import { owned } from '../internal/controller';
import { emit } from '../internal/events';
import { register, UiElement } from './base';

/**
 * `<ui-preview-trigger>`: a thin light-DOM adapter around `attachPreviewTrigger`.
 * Parts are `trigger` (the link or control that opens the preview), `popup` and an
 * optional `arrow`. Structured options (functions) are properties only.
 */
export class PreviewTriggerElement extends UiElement<PreviewTriggerOptions, PreviewTriggerHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        'default-open': { key: 'defaultOpen', type: 'boolean' },
        delay: { key: 'delay', type: 'number' },
        'close-delay': { key: 'closeDelay', type: 'number' },
        placement: { key: 'placement', type: { enum: PLACEMENTS } },
        offset: { key: 'offset', type: 'number' },
        'cross-offset': { key: 'crossOffset', type: 'number' },
        'container-padding': { key: 'containerPadding', type: 'number' },
        'arrow-boundary-offset': { key: 'arrowBoundaryOffset', type: 'number' },
    } as const;
    static override observedSubtreeAttributes = ['aria-describedby', 'tabindex', 'href'];

    protected readonly family = 'preview-trigger';

    private partOf(name: string): HTMLElement | null {
        return owned(this, `[data-ui-part="${name}"]`)[0] ?? null;
    }
    protected partsComplete(): boolean {
        return !!this.partOf('trigger') && !!this.partOf('popup');
    }
    protected structure(): readonly unknown[] {
        return [this.partOf('trigger'), this.partOf('popup'), this.partOf('arrow')];
    }
    protected attachController(options: PreviewTriggerOptions): PreviewTriggerHandle {
        return attachPreviewTrigger(this, options);
    }
    protected eventOptions(): Partial<PreviewTriggerOptions> {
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

register('ui-preview-trigger', PreviewTriggerElement);
