/**
 * Form family: the native form with server-error distribution, per-field
 * validation display, and the shared `attachField` that dependent families
 * (text-field, number-field, checkbox, select, ...) use for the same behaviour.
 * Safe to import without a DOM.
 */
export { attachField } from './field';
export { attachForm } from './form';
export type {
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
