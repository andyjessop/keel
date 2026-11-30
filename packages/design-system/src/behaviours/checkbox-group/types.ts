import type { Controller } from '../../internal/controller';
import type { PressDetail } from '../../internal/press';
import type { ValidateResult, ValidationBehavior, ValidationResult } from '../form';

export type { PressDetail, ValidateResult, ValidationBehavior, ValidationResult };

export type CheckboxGroupReason = 'input' | 'reset';

export interface CheckboxGroupValueRequest {
    /** The proposed complete array (a fresh copy). */
    readonly value: string[];
    readonly reason: CheckboxGroupReason;
    /** Reason `input`: the toggled item's value. */
    readonly item?: string;
    /** Reason `input`: its proposed checkedness. */
    readonly checked?: boolean;
    /** The native `input` event (`input`) or the form `reset` event (`reset`). */
    readonly originalEvent?: Event;
}

export interface CheckboxGroupValueChange {
    /** The accepted complete array (a fresh copy). */
    readonly value: string[];
    readonly reason: CheckboxGroupReason;
}

export interface CheckboxGroupOptions {
    /** Controlled when defined. `[]` is a controlled empty value; null is a TypeError. */
    value?: readonly string[];
    /** Uncontrolled initial value and reset baseline. */
    defaultValue?: readonly string[];
    /** Writes native `disabled` on every item and `aria-disabled` on the surface. */
    disabled?: boolean;
    /** Writes `aria-readonly` on every item and prevents toggling. */
    readOnly?: boolean;
    /** At least one value. */
    required?: boolean;
    /** Controlled isInvalid. Undefined is not controlled. */
    invalid?: boolean;
    validate?: (value: string[]) => ValidateResult;
    validationBehavior?: ValidationBehavior;
    /** Element-internal: the uncontrolled start value carried across reconnect and reattach. Never an attribute. */
    restoredValue?: readonly string[];
    /** Direct attachment: return false to refuse an uncontrolled change. The element replaces it with `ui-value-request`. */
    onValueRequest?: (request: CheckboxGroupValueRequest) => boolean | void;
    /** Direct attachment. The element replaces it with `ui-value-change`. */
    onValueChange?: (change: CheckboxGroupValueChange) => void;
    /** Direct attachment: press phases of an item. The element replaces it with `ui-press` on the item. */
    onPressPhase?: (detail: PressDetail, item: HTMLInputElement) => void;
}

export interface CheckboxGroupHandle extends Controller<CheckboxGroupOptions> {
    refresh: () => void;
    /** Focus the first enabled item. */
    focus: (options?: FocusOptions) => void;
    /** The accepted array: a new copy on every read. */
    readonly value: string[];
    /** The owned item inputs in tree order (a new array). */
    readonly items: HTMLInputElement[];
    /** The displayed validation. */
    validation: () => ValidationResult;
}
