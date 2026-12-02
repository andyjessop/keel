/**
 * `ui-switch`: a light-DOM wrapper around one native
 * `<input type="checkbox" data-ui-part="input">` (the switch) and the form
 * family's label, description and error parts. All behaviour lives in
 * `attachSwitch`; this class supplies attributes, readiness and events.
 */
import {
    attachSwitch,
    switchStructure,
    type SwitchHandle,
    type SwitchOptions,
    type ValidationResult,
} from '../behaviours/switch';
import { owned } from '../internal/controller';
import { emit, register, UiElement } from './base';

export class UiSwitchElement extends UiElement<SwitchOptions, SwitchHandle> {
    static override attributeOptions = {
        'default-checked': { key: 'defaultChecked', type: 'boolean' },
        disabled: { key: 'disabled', type: 'boolean' },
        readonly: { key: 'readOnly', type: 'boolean' },
        required: { key: 'required', type: 'boolean' },
        'validation-behavior': { key: 'validationBehavior', type: { enum: ['native', 'aria'] } },
    } as const;
    static override observedSubtreeAttributes = ['required', 'checked', 'type', 'form', 'data-ui-validation-behavior', 'data-ui-content'];
    protected readonly family = 'switch';

    protected partsComplete(): boolean {
        // Two or more is deliberately "complete": attachSwitch then reports the duplicate.
        return owned(this, '[data-ui-part="input"]').length > 0;
    }
    protected structure(): readonly unknown[] {
        return switchStructure(this);
    }
    protected attachController(options: SwitchOptions): SwitchHandle {
        return attachSwitch(this, options);
    }
    protected eventOptions(): Partial<SwitchOptions> {
        return {
            onValueRequest: (request) => emit(this, 'ui-value-request', request),
            onValueChange: (change) => {
                emit(this, 'ui-value-change', change);
            },
            onPressPhase: (detail) => {
                emit(this, 'ui-press', detail);
            },
        };
    }

    /** The accepted boolean; false while the element is not attached. */
    get checked(): boolean {
        return this.handle?.checked ?? false;
    }
    /** The native input part, or null while the element is not attached. */
    get control(): HTMLInputElement | null {
        return this.handle?.control ?? null;
    }
    /** The displayed validation, or null while not attached. */
    validation(): ValidationResult | null {
        return this.handle?.validation() ?? null;
    }
    /** Focus the input part. A no-op while not attached. */
    override focus(options?: FocusOptions): void {
        this.handle?.focus(options);
    }
}

register('ui-switch', UiSwitchElement);
