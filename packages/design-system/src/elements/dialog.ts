import { attachDialog, type DialogHandle, type DialogOptions } from '../behaviours/dialog';
import { optionalPart, owned, part } from '../internal/controller';
import { emit, register, UiElement } from './base';

/**
 * `ui-dialog` (contract `modal`, revision 1): light-DOM adapter around one
 * native `<dialog data-ui-part="dialog">`, an optional `trigger` part beside it
 * and the dialog's own optional title, description, close, content and footer
 * parts. All behaviour lives in `attachDialog`.
 */
export class DialogElement extends UiElement<DialogOptions, DialogHandle> {
    static override attributeOptions = {
        'default-open': { key: 'defaultOpen', type: 'boolean' },
        'backdrop-dismiss': { key: 'backdropDismiss', type: 'boolean' },
        'keyboard-dismiss-disabled': { key: 'keyboardDismissDisabled', type: 'boolean' },
        'presence-timeout': { key: 'presenceTimeout', type: 'number' },
        activity: { key: 'activity', type: { enum: ['idle', 'loading', 'working'] } },
        result: { key: 'result', type: { enum: ['none', 'success', 'error', 'cancelled'] } },
    } as const;
    // The naming relations read these on the dialog; a host change re-runs the evaluation. `open` lets a dialog
    // that was authored open (invalid structure) recover when the attribute is removed.
    static override observedSubtreeAttributes = ['aria-label', 'aria-labelledby', 'aria-describedby', 'role', 'open'];
    protected readonly family = 'dialog';

    private dialogs(): HTMLElement[] {
        return owned(this, '[data-ui-part="dialog"]');
    }
    private triggerPart(): HTMLElement | null {
        return owned(this, '[data-ui-part="trigger"]')[0] ?? null;
    }
    /** Waits only while there is no dialog part. Duplicates and non-dialogs attach and fail loudly. */
    protected partsComplete(): boolean {
        return this.dialogs().length >= 1;
    }
    protected structure(): readonly unknown[] {
        const duplicate = ['title', 'description', 'trigger'].some((name) => owned(this, `[data-ui-part="${name}"]`).length > 1);
        return [this.dialogs()[0] ?? null, this.triggerPart(), duplicate ? 'duplicate' : null];
    }
    protected attachController(options: DialogOptions): DialogHandle {
        const dialog = part(this, 'dialog');
        optionalPart(this, 'trigger');
        const trigger = this.triggerPart();
        return attachDialog(dialog, trigger ? { ...options, trigger } : options);
    }
    protected eventOptions(): Partial<DialogOptions> {
        const options: Partial<DialogOptions> = {
            onOpenChange: (open: boolean) => {
                emit(this, 'ui-open-change', { open });
            },
            onOpenRequest: (request) => emit(this, 'ui-open-request', request),
        };
        const trigger = this.triggerPart();
        if (trigger) options.trigger = trigger;
        // A negative `presence-timeout` is out of range: treated as absent (the explicit field, if any, stands).
        const timeout = Number(this.getAttribute('presence-timeout'));
        if (this.hasAttribute('presence-timeout') && Number.isFinite(timeout) && timeout < 0) {
            options.presenceTimeout = this.options.presenceTimeout;
        }
        return options;
    }
    /** Open the dialog. `invoker` is the element that receives focus again when it closes. */
    show(invoker?: HTMLElement): void {
        this.handle?.show(invoker);
    }
    hide(): void {
        this.handle?.hide();
    }
}

register('ui-dialog', DialogElement);
