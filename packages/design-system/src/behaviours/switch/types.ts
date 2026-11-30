import type { Controller } from '../../internal/controller';
import type { PressDetail } from '../../internal/press';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type { PressDetail, ValidateResult, ValidationBehavior, ValidationResult };

export type SwitchReason = 'input' | 'reset';

export interface SwitchValueRequest {
    /** The proposed on/off value. */
    readonly value: boolean;
    readonly reason: SwitchReason;
    /** The native `input` event (`input`) or the form `reset` event (`reset`). */
    readonly originalEvent?: Event;
}

export interface SwitchValueChange {
    /** The accepted value. */
    readonly value: boolean;
    readonly reason: SwitchReason;
}

export interface SwitchOptions {
    /** Controlled when defined. `false` is a controlled off value. */
    checked?: boolean;
    /** Uncontrolled initial value and reset baseline. Written to the input's `checked` attribute. */
    defaultChecked?: boolean;
    /** True writes the native `disabled` attribute on the input part. */
    disabled?: boolean;
    /** True writes `aria-readonly="true"` and prevents mutation. */
    readOnly?: boolean;
    /** True writes native `required` (native behaviour) or `aria-required="true"` (aria behaviour). */
    required?: boolean;
    /** Controlled isInvalid. Undefined is not controlled. */
    invalid?: boolean;
    validate?: (checked: boolean) => ValidateResult;
    validationBehavior?: ValidationBehavior;
    /** Direct attachment: return false to refuse an uncontrolled activation. The element replaces it with `ui-value-request`. */
    onValueRequest?: (request: SwitchValueRequest) => boolean | void;
    /** Direct attachment. The element replaces it with `ui-value-change`. */
    onValueChange?: (change: SwitchValueChange) => void;
    /** Direct attachment. The element replaces it with `ui-press`. */
    onPressPhase?: (detail: PressDetail) => void;
}

export interface SwitchHandle extends Controller<SwitchOptions> {
    refresh: () => void;
    /** Focus the input part. */
    focus: (options?: FocusOptions) => void;
    /** The accepted boolean. */
    readonly checked: boolean;
    /** The native input part. */
    readonly control: HTMLInputElement;
    /** The displayed validation from the field. */
    validation: () => ValidationResult;
}
