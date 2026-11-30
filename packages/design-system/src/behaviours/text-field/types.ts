import type { Controller } from '../../internal/controller';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type { ValidateResult, ValidationBehavior, ValidationResult };

export type TextFieldReason = 'input' | 'composition' | 'reset' | 'command' | 'clear';
/** The reasons a caller may pass to `propose`. `command` is the default. */
export type ProposeReason = 'command' | 'clear';

export interface TextFieldValueRequest {
    /** The proposed string. */
    readonly value: string;
    readonly reason: TextFieldReason;
    /** From the native input event; `insertCompositionText` for a composition; absent for reset and command. */
    readonly inputType?: string;
    /** The native input, compositionend or form reset event; absent for a command. */
    readonly originalEvent?: Event;
}

export interface TextFieldValueChange {
    /** The committed string. */
    readonly value: string;
    readonly reason: TextFieldReason;
}

export interface TextFieldOptions {
    /** Controlled when defined. The empty string is a controlled empty value. */
    value?: string;
    /** Uncontrolled initial value and reset baseline. Written to `control.defaultValue`. */
    defaultValue?: string;
    /** True writes the native `disabled` attribute on the input part. */
    disabled?: boolean;
    /** True writes the native `readonly` attribute. */
    readOnly?: boolean;
    /** True writes native `required` (native behaviour) or `aria-required="true"` (aria behaviour). */
    required?: boolean;
    /** Controlled isInvalid. Undefined is not controlled. */
    invalid?: boolean;
    validate?: (value: string) => ValidateResult;
    validationBehavior?: ValidationBehavior;
    /** Direct attachment: return false to refuse an uncontrolled edit. The element replaces it with `ui-value-request`. */
    onValueRequest?: (request: TextFieldValueRequest) => boolean | void;
    /** Direct attachment. The element replaces it with `ui-value-change`. */
    onValueChange?: (change: TextFieldValueChange) => void;
}

export interface TextFieldHandle extends Controller<TextFieldOptions> {
    refresh: () => void;
    /** Propose a value exactly as if the user had produced it (reason 'command'). */
    propose: (value: string, reason?: ProposeReason) => void;
    focus: (options?: FocusOptions) => void;
    /** The committed string. */
    readonly value: string;
    /** True between compositionstart and its resolution. */
    readonly composing: boolean;
    /** The displayed validation. */
    validation: () => ValidationResult;
}
