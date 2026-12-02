/**
 * Form family: the native form with server-error distribution, per-field
 * validation display, and the shared `attachField` that dependent families
 * (text-field, number-field, checkbox, select, ...) use for the same behaviour.
 * Safe to import without a DOM.
 */
import type { Scope } from '../../internal/scope';
import { joinForm } from './context';
import type { ValidationBehavior } from './types';

export { attachField } from './field';
export { attachForm } from './form';

/**
 * Read-only subscription to the validation behaviour of the form that owns
 * `form` (set by `ui-form`/`attachForm`, `native` when no form controller is
 * attached). For families that compose a field and must follow the form's
 * behaviour, such as text-field's `required` mapping. Owned by `scope`.
 * Returns a getter for the current behaviour.
 */
export function observeFormValidation(
    scope: Scope,
    form: HTMLFormElement,
    onChange: (behaviour: ValidationBehavior) => void,
): () => ValidationBehavior {
    const member = joinForm(scope, form, {
        config: (config) => onChange(config.behaviour),
        ack: () => undefined,
    });
    return () => member.config().behaviour;
}
export type {
    FieldGroup,
    FieldHandle,
    FieldOptions,
    FieldSettings,
    FieldSource,
    FormHandle,
    FormOptions,
    FormViewDescriptor,
    ValidateResult,
    ValidationBehavior,
    ValidationErrors,
    ValidationResult,
    ValidityDetails,
    ViewChange,
    ViewReason,
} from './types';
