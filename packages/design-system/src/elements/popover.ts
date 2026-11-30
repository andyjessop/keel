import {
    attachPopover,
    INITIAL_FOCUS,
    PLACEMENTS,
    POPUP_TYPES,
    type PopoverHandle,
    type PopoverOptions,
    TRIGGER_ACTIONS,
    TRIGGER_TYPES,
} from '../behaviours/popover';
import { owned } from '../internal/controller';
import { emit } from '../internal/events';
import { register, UiElement } from './base';

/**
 * `<ui-popover>`: a thin light-DOM adapter around `attachPopover`. Parts are
 * `trigger`, `popup` and an optional `arrow`. Structured options (functions,
 * elements) are properties only; `open` is never an attribute.
 */
export class PopoverElement extends UiElement<PopoverOptions, PopoverHandle> {
    static override attributeOptions = {
        disabled: { key: 'disabled', type: 'boolean' },
        'default-open': { key: 'defaultOpen', type: 'boolean' },
        placement: { key: 'placement', type: { enum: PLACEMENTS } },
        offset: { key: 'offset', type: 'number' },
        'cross-offset': { key: 'crossOffset', type: 'number' },
        'container-padding': { key: 'containerPadding', type: 'number' },
        'max-height': { key: 'maxHeight', type: 'number' },
        'arrow-boundary-offset': { key: 'arrowBoundaryOffset', type: 'number' },
        'non-modal': { key: 'nonModal', type: 'boolean' },
        'keyboard-dismiss-disabled': { key: 'keyboardDismissDisabled', type: 'boolean' },
        'close-on-focus-out': { key: 'closeOnFocusOut', type: 'boolean' },
        'initial-focus': { key: 'initialFocus', type: { enum: INITIAL_FOCUS } },
        'skip-animation': { key: 'skipAnimation', type: 'boolean' },
        'trigger-type': { key: 'triggerType', type: { enum: TRIGGER_TYPES } },
        'trigger-action': { key: 'triggerAction', type: { enum: TRIGGER_ACTIONS } },
        'popup-type': { key: 'popupType', type: { enum: POPUP_TYPES } },
    } as const;

    protected readonly family = 'popover';

    private partOf(name: string): HTMLElement | null {
        return owned(this, `[data-ui-part="${name}"]`)[0] ?? null;
    }
    protected partsComplete(): boolean {
        return !!this.partOf('trigger') && !!this.partOf('popup');
    }
    protected structure(): readonly unknown[] {
        return [this.partOf('trigger'), this.partOf('popup'), this.partOf('arrow')];
    }
    protected attachController(options: PopoverOptions): PopoverHandle {
        return attachPopover(this, options);
    }
    protected eventOptions(): Partial<PopoverOptions> {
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

register('ui-popover', PopoverElement);
