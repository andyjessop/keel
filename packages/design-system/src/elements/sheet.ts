import { attachSheet, type SheetHandle, type SheetOptions } from '../behaviours/sheet';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

/**
 * `ui-sheet` (contract `sheet`): light-DOM adapter around one native
 * `<dialog data-ui-part="sheet">`, an optional `trigger` part and the dialog's
 * content and footer parts. All behaviour lives in `attachSheet`.
 */
export class SheetElement extends UiElement<SheetOptions, SheetHandle> {
    static override attributeOptions = {
        position: { key: 'position', type: { enum: ['top', 'bottom', 'left', 'right', 'start', 'end', 'center'] } },
        'swipe-direction': {
            key: 'swipeDirection',
            type: { enum: ['top', 'bottom', 'vertical', 'left', 'right', 'start', 'end', 'horizontal'] },
        },
        'prevent-dismissal': { key: 'preventDismissal', type: 'boolean' },
        'default-open': { key: 'defaultOpen', type: 'boolean' },
        'presence-timeout': { key: 'presenceTimeout', type: 'number' },
        activity: { key: 'activity', type: { enum: ['idle', 'loading', 'working'] } },
        result: { key: 'result', type: { enum: ['none', 'success', 'error', 'cancelled'] } },
    } as const;
    // The naming relations and the open state are read on the sheet's dialog; a host change re-runs the evaluation.
    static override observedSubtreeAttributes = ['aria-label', 'aria-labelledby', 'aria-describedby', 'role', 'open'];
    protected readonly family = 'sheet';

    private sheets(): HTMLElement[] {
        return owned(this, '[data-ui-part="sheet"]');
    }
    /** Waits only while there is no sheet part. Duplicates attach and fail loudly. */
    protected partsComplete(): boolean {
        return this.sheets().length >= 1;
    }
    protected structure(): readonly unknown[] {
        const duplicate = ['trigger'].some((name) => owned(this, `[data-ui-part="${name}"]`).length > 1);
        return [this.sheets()[0] ?? null, owned(this, '[data-ui-part="trigger"]')[0] ?? null, duplicate ? 'duplicate' : null];
    }
    protected attachController(options: SheetOptions): SheetHandle {
        return attachSheet(this, options);
    }
    protected eventOptions(): Partial<SheetOptions> {
        return {
            onOpenChange: (open: boolean) => {
                emit(this, 'ui-open-change', { open });
            },
            onOpenRequest: (request) => emit(this, 'ui-open-request', request),
        };
    }
    /** Open the sheet. `invoker` receives focus again when it closes. */
    show(invoker?: HTMLElement): void {
        this.handle?.show(invoker);
    }
    hide(): void {
        this.handle?.hide();
    }
}

register('ui-sheet', SheetElement);
