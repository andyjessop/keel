import type { Controller } from '../../internal/controller';
import type { PressDetail } from '../../internal/press';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type { PressDetail, ValidateResult, ValidationBehavior, ValidationResult };

export type RadioGroupReason = 'input' | 'reset';
export type RadioGroupOrientation = 'vertical' | 'horizontal';

export interface RadioGroupValueRequest {
    /** The proposed accepted value: the selected item's value, or the reset baseline. */
    readonly value: string | null;
    readonly reason: RadioGroupReason;
    /** The native `input` event (`input`) or the form `reset` event (`reset`). */
    readonly originalEvent?: Event;
}

export interface RadioGroupValueChange {
    readonly value: string | null;
    readonly reason: RadioGroupReason;
}

export interface RadioGroupOptions {
    /** Controlled when not `undefined`. `null` is a controlled empty value. */
    value?: string | null;
    /** Uncontrolled initial value and reset baseline. Omitted: the markup's `checked` attribute, else `null`. */
    defaultValue?: string | null;
    /** Default `vertical`. Changes only the read-only arrow path and the radiogroup's `aria-orientation`. */
    orientation?: RadioGroupOrientation;
    /** Native `disabled` on every owned item (the accepted value is kept). */
    disabled?: boolean;
    /** Refuses selection; focus and arrow movement remain. */
    readOnly?: boolean;
    /** While the accepted value is `null`, enabled items are natively `required` (contract A-5). */
    required?: boolean;
    /** Controlled `isInvalid` (form `FieldSettings.invalid`). `undefined` is not controlled. */
    invalid?: boolean;
    /** Synchronous field validation of the accepted value (`null` when empty). */
    validate?: (value: string | null) => ValidateResult;
    validationBehavior?: ValidationBehavior;
    /** Element-internal (RG-08): the uncontrolled start value after a reconnect. `undefined` means absent. */
    restoredValue?: string | null;
    /** Direct attachment; the element replaces it with `ui-value-request`. Return `false` to refuse (uncontrolled only). */
    onValueRequest?: (request: RadioGroupValueRequest) => boolean | void;
    /** Direct attachment; the element replaces it with `ui-value-change`. */
    onValueChange?: (change: RadioGroupValueChange) => void;
    /** Direct attachment; the element replaces it with `ui-press` on the item. */
    onPressPhase?: (detail: PressDetail, item: HTMLInputElement) => void;
}

export interface RadioGroupHandle extends Controller<RadioGroupOptions> {
    refresh: () => void;
    /** Focus the checked enabled item, else the first enabled item. No-op when there is none. */
    focus: (options?: FocusOptions) => void;
    /** The accepted value. */
    readonly value: string | null;
    /** The owned radio inputs in tree order (a new array). */
    readonly items: HTMLInputElement[];
    /** The displayed validation. */
    validation: () => ValidationResult;
}
