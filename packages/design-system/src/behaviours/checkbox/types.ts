import type { Controller } from '../../internal/controller';
import type { PressDetail } from '../../internal/press';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type { PressDetail, ValidateResult, ValidationBehavior, ValidationResult };

export type CheckboxReason = 'input' | 'reset';

export interface CheckboxValueRequest {
    /** The proposed checkedness. */
    readonly value: boolean;
    readonly reason: CheckboxReason;
    /** The native `input` event (`input`) or the form `reset` event (`reset`). */
    readonly originalEvent?: Event;
}

export interface CheckboxValueChange {
    /** The accepted checkedness. */
    readonly value: boolean;
    readonly reason: CheckboxReason;
}

export interface CheckboxOptions {
    /** Controlled when defined. `false` is a controlled unchecked value. */
    checked?: boolean;
    /** Uncontrolled initial value and reset baseline. Written to the input's `checked` attribute. */
    defaultChecked?: boolean;
    /** Presentation only; default false. The host owns it: no request, no cycle. */
    indeterminate?: boolean;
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
    /** Attach no validation field; a group owns validity. */
    grouped?: boolean;
    /** Direct attachment: return false to refuse an uncontrolled activation. The element replaces it with `ui-value-request`. */
    onValueRequest?: (request: CheckboxValueRequest) => boolean | void;
    /** Direct attachment. The element replaces it with `ui-value-change`. */
    onValueChange?: (change: CheckboxValueChange) => void;
    /** Direct attachment. The element replaces it with `ui-press`. */
    onPressPhase?: (detail: PressDetail) => void;
}

export interface CheckboxHandle extends Controller<CheckboxOptions> {
    refresh: () => void;
    /** Focus the input part. */
    focus: (options?: FocusOptions) => void;
    /** The accepted boolean. */
    readonly checked: boolean;
    /** The native input part: the validity carrier for a group. */
    readonly control: HTMLInputElement;
    /** The displayed validation. Valid when `grouped`. */
    validation: () => ValidationResult;
}
