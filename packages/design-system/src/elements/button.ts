import { attachButton, type ButtonHandle, type ButtonOptions } from '../behaviours/button';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

/**
 * `<ui-button>`: a thin light-DOM wrapper around one native
 * `<button data-ui-part="button">` and an optional `[data-ui-part="status"]`
 * live region. It never replaces the native button. Behaviour lives in
 * `attachButton`; this class only supplies attributes, readiness and events.
 */
export class ButtonElement extends UiElement<ButtonOptions, ButtonHandle> {
    static override attributeOptions = {
        pending: { key: 'pending', type: 'boolean' },
        result: { key: 'result', type: { enum: ['none', 'success', 'error', 'cancelled'] } },
        'auto-focus': { key: 'autoFocus', type: 'boolean' },
        'exclude-from-tab-order': { key: 'excludeFromTabOrder', type: 'boolean' },
        'prevent-focus-on-press': { key: 'preventFocusOnPress', type: 'boolean' },
        'pending-label': { key: 'pendingLabel', type: 'string' },
        'settled-label': { key: 'settledLabel', type: 'string' },
    } as const;
    protected readonly family = 'button';
    /** Autofocus belongs to the first successful attachment of this element, not to a reconnect or reattach. */
    #attachedOnce = false;

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachButton then reports the duplicate.
        return owned(this, '[data-ui-part="button"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return [owned(this, '[data-ui-part="button"]')[0] ?? null, owned(this, '[data-ui-part="status"]')[0] ?? null];
    }
    protected attachController(options: ButtonOptions): ButtonHandle {
        const handle = attachButton(this, { ...options, autoFocus: options.autoFocus === true && !this.#attachedOnce });
        this.#attachedOnce = true;
        return handle;
    }
    protected eventOptions(): Partial<ButtonOptions> {
        return {
            onAction: (detail) => {
                emit(this, 'ui-action', detail);
            },
            onPressPhase: (detail) => {
                emit(this, 'ui-press', detail);
            },
        };
    }
    /** Focus the native button. A no-op while the element is not attached or the button is disabled. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-button', ButtonElement);
