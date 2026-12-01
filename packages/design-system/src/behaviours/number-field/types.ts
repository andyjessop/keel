import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type { ValidateResult, ValidationBehavior, ValidationResult };

/** Why a committed number changes. `commit` covers blur, Enter and a whole-field paste. */
export type NumberValueReason = 'commit' | 'increment' | 'decrement' | 'increment-to-max' | 'decrement-to-min' | 'reset';

export interface NumberValueRequest {
    /** The proposed number. NaN means empty. */
    readonly value: number;
    readonly reason: NumberValueReason;
    /** The key, pointer, wheel, paste or form event that asked for the change, when there is one. */
    readonly originalEvent?: Event;
}

export interface NumberValueChange {
    readonly value: number;
    readonly reason: NumberValueReason;
}

export interface NumberInputRequest {
    /** The proposed edit text (partial text is allowed). */
    readonly value: string;
    readonly reason: 'input' | 'composition';
    readonly originalEvent?: Event;
}

export interface NumberFieldOptions {
    /** Controlled when defined. NaN or null is the controlled empty value. */
    value?: number | null;
    /** Uncontrolled initial value and reset target. Default NaN (empty). */
    defaultValue?: number | null;
    minValue?: number;
    maxValue?: number;
    step?: number;
    /** Intl options; they also control parsing and which characters are accepted. */
    formatOptions?: Intl.NumberFormatOptions;
    /** `snap` (default) clamps and snaps on commit; `validate` keeps the value and reports it invalid. */
    commitBehavior?: 'snap' | 'validate';
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    /** Controlled invalid state. Undefined is not controlled. */
    invalid?: boolean;
    validationBehavior?: ValidationBehavior;
    /** True disables the wheel. The wheel is also ignored when disabled, read-only or outside the field. */
    wheelDisabled?: boolean;
    /** Overrides the localised stepper name prefix ("Increase {fieldLabel}"). */
    incrementLabel?: string;
    decrementLabel?: string;
    /** Direct attachment: return false to refuse a committed change. The element replaces it with `ui-value-request`. */
    onValueRequest?: (request: NumberValueRequest) => boolean | void;
    /** Direct attachment: an accepted uncontrolled change. The element replaces it with `ui-value-change`. */
    onValueChange?: (change: NumberValueChange) => void;
    /** Direct attachment: return false to refuse an edit. The element replaces it with `ui-input-request`. */
    onInputRequest?: (request: NumberInputRequest) => boolean | void;
}

export interface NumberFieldHandle {
    /** Replace the complete options snapshot. Switching controlled and uncontrolled throws. */
    update: (options: NumberFieldOptions) => void;
    /** Re-read the DOM text, the locale and the format. */
    refresh: () => void;
    destroy: () => void;
    focus: (options?: FocusOptions) => void;
    /** The committed number, NaN when empty. */
    readonly value: number;
    /** The edit text as the user sees it. */
    readonly text: string;
    /** The displayed validation. */
    validation: () => ValidationResult;
}
