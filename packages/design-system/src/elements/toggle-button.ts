import { attachToggleButton, type ToggleButtonHandle, type ToggleButtonOptions } from '../behaviours/toggle-button';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

/**
 * `<ui-toggle-button>`: a thin light-DOM wrapper around one native
 * `<button data-ui-part="toggle">`. It never replaces the native button.
 * Behaviour lives in `attachToggleButton`; this class supplies attributes,
 * readiness, the DOM events and the read-only readouts.
 *
 * `selected` is a property only: a boolean attribute cannot express controlled
 * `false`. `default-selected` is the uncontrolled initial value.
 */
export class ToggleButtonElement extends UiElement<ToggleButtonOptions, ToggleButtonHandle> {
    static override attributeOptions = {
        'default-selected': { key: 'defaultSelected', type: 'boolean' },
        'exclude-from-tab-order': { key: 'excludeFromTabOrder', type: 'boolean' },
        'prevent-focus-on-press': { key: 'preventFocusOnPress', type: 'boolean' },
        'auto-focus': { key: 'autoFocus', type: 'boolean' },
    } as const;
    protected readonly family = 'toggle-button';
    /** Autofocus belongs to the first successful attachment of this element, not to a reconnect or reattach. */
    #attachedOnce = false;

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachToggleButton then reports the duplicate.
        return owned(this, '[data-ui-part="toggle"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        // A changed native toggle or a changed data-ui-key is a re-registration: the controller reattaches.
        const toggle = owned<HTMLButtonElement>(this, '[data-ui-part="toggle"]')[0] ?? null;
        return [toggle, toggle?.getAttribute('data-ui-key') ?? null];
    }
    protected attachController(options: ToggleButtonOptions): ToggleButtonHandle {
        const handle = attachToggleButton(this, { ...options, autoFocus: options.autoFocus === true && !this.#attachedOnce });
        this.#attachedOnce = true;
        return handle;
    }
    protected eventOptions(): Partial<ToggleButtonOptions> {
        return {
            // emit returns false when the request was cancelled with preventDefault(), which refuses an uncontrolled change.
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onPressPhase: (detail) => {
                emit(this, 'ui-press', detail);
            },
        };
    }
    /** An uncontrolled value is kept across disconnect and reattach; a controlled value is never preserved. */
    protected override preserve(handle: ToggleButtonHandle, options: ToggleButtonOptions): Partial<ToggleButtonOptions> {
        return options.selected === undefined ? { defaultSelected: handle.selected } : {};
    }
    /** Focus the native toggle. A no-op while the element is not attached or the toggle is disabled. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
    /** The committed selection, or null while the element is not attached. */
    get selected(): boolean | null {
        return this.handle?.selected ?? null;
    }
    /** The native toggle, or null while the element is not attached. */
    get control(): HTMLButtonElement | null {
        return this.handle?.control ?? null;
    }
}

register('ui-toggle-button', ToggleButtonElement);
