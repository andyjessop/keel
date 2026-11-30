import type { Controller } from '../../internal/controller';
import type { TextFieldValueChange, TextFieldValueRequest, ValidateResult, ValidationBehavior, ValidationResult } from '../text-field';

export type { TextFieldValueChange, TextFieldValueRequest, ValidateResult, ValidationBehavior, ValidationResult };

/** Enter, while the field is editable and not composing and the request was not already prevented. */
export interface SearchFieldSubmitRequest {
    /** The accepted query at the moment of Enter. */
    readonly value: string;
    /** The keydown that was pressed. */
    readonly originalEvent: KeyboardEvent;
}

/**
 * Search field options. The text-field options apply unchanged (see the
 * text-field contract); `onSubmitRequest` is the direct-attachment form of
 * `ui-submit-request`. The native `type` is host-owned: it defaults to `search`
 * only when the input has no `type` attribute.
 */
export interface SearchFieldOptions {
    value?: string;
    defaultValue?: string;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    invalid?: boolean;
    validate?: (value: string) => ValidateResult;
    validationBehavior?: ValidationBehavior;
    /** Direct attachment: return false to refuse an uncontrolled change. Reason `clear` for Escape and the clear button. */
    onValueRequest?: (request: TextFieldValueRequest) => boolean | void;
    /** Direct attachment: accepted uncontrolled changes only. */
    onValueChange?: (change: TextFieldValueChange) => void;
    /** Direct attachment: return false to consume Enter (suppressing the native submission). */
    onSubmitRequest?: (request: SearchFieldSubmitRequest) => boolean | void;
}

export interface SearchFieldHandle extends Controller<SearchFieldOptions> {
    refresh: () => void;
    /** Focus the input part. */
    focus: (options?: FocusOptions) => void;
    /** The accepted query. */
    readonly value: string;
    /** True between compositionstart and its resolution. */
    readonly composing: boolean;
    /** The displayed validation. */
    validation: () => ValidationResult;
}
