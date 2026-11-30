/**
 * Pure helpers for the form family: validation result values, validity
 * snapshots, option checks and the few native reads that more than one module
 * needs. No machine and no resources here.
 */
import type {
    FieldOptions,
    FieldSettings,
    FormOptions,
    ValidateResult,
    ValidationErrors,
    ValidationResult,
    ValidityDetails,
} from './types';

export const VALID_DETAILS: ValidityDetails = Object.freeze({
    badInput: false,
    customError: false,
    patternMismatch: false,
    rangeOverflow: false,
    rangeUnderflow: false,
    stepMismatch: false,
    tooLong: false,
    tooShort: false,
    typeMismatch: false,
    valueMissing: false,
    valid: true,
});
const CUSTOM_DETAILS: ValidityDetails = Object.freeze({ ...VALID_DETAILS, customError: true, valid: false });
const NONE: readonly string[] = Object.freeze([]);

export const VALID: ValidationResult = Object.freeze({
    isInvalid: false,
    validationErrors: NONE,
    validationDetails: VALID_DETAILS,
});

/** An invalid result made of custom messages (client, server or controlled). */
export function customResult(errors: readonly string[]): ValidationResult {
    return { isInvalid: true, validationErrors: errors, validationDetails: CUSTOM_DETAILS };
}

export function snapshotValidity(validity: ValidityState): ValidityDetails {
    return {
        badInput: validity.badInput,
        customError: validity.customError,
        patternMismatch: validity.patternMismatch,
        rangeOverflow: validity.rangeOverflow,
        rangeUnderflow: validity.rangeUnderflow,
        stepMismatch: validity.stepMismatch,
        tooLong: validity.tooLong,
        tooShort: validity.tooShort,
        typeMismatch: validity.typeMismatch,
        valueMissing: validity.valueMissing,
        valid: validity.valid,
    };
}

export function nativeResult(details: ValidityDetails, message: string): ValidationResult {
    return details.valid
        ? VALID
        : { isInvalid: true, validationErrors: message ? [message] : NONE, validationDetails: details };
}

export function sameResult(a: ValidationResult, b: ValidationResult): boolean {
    return (
        a.isInvalid === b.isInvalid &&
        a.validationErrors.length === b.validationErrors.length &&
        a.validationErrors.every((message, index) => message === b.validationErrors[index])
    );
}

/** Messages from a server value: a string or an array, falsy entries dropped. */
export function asMessages(value: unknown): string[] {
    if (!value) return [];
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === 'string' && entry !== '');
    return [];
}

/** Only non-empty strings count as errors; booleans, nullish and other values mean valid. */
export function normaliseValidate(result: ValidateResult): string[] {
    return asMessages(result);
}

export function isThenable(value: unknown): boolean {
    return typeof value === 'object' && value !== null && typeof (value as { then?: unknown }).then === 'function';
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertSettings(name: string, settings: unknown): asserts settings is FieldSettings {
    if (!isRecord(settings)) throw new TypeError(`${name} must be an object`);
    const { validate, invalid, validationBehavior } = settings;
    if (validate !== undefined && typeof validate !== 'function') throw new TypeError(`${name}.validate must be a function`);
    if (invalid !== undefined && typeof invalid !== 'boolean') throw new TypeError(`${name}.invalid must be a boolean`);
    if (validationBehavior !== undefined && validationBehavior !== 'native' && validationBehavior !== 'aria')
        throw new TypeError(`${name}.validationBehavior must be 'native' or 'aria'`);
}

export function assertFormOptions(options: unknown): asserts options is FormOptions {
    if (!isRecord(options)) throw new TypeError('Form options must be an object');
    const { validationBehavior, validationErrors, fields, onViewChange } = options;
    if (validationBehavior !== undefined && validationBehavior !== 'native' && validationBehavior !== 'aria')
        throw new TypeError("validationBehavior must be 'native' or 'aria'");
    if (validationErrors !== undefined && validationErrors !== null && !isRecord(validationErrors))
        throw new TypeError('validationErrors must be an object, null or undefined');
    if (fields !== undefined) {
        if (!isRecord(fields)) throw new TypeError('fields must be an object keyed by field name');
        for (const [key, settings] of Object.entries(fields)) assertSettings(`fields.${key}`, settings);
    }
    if (onViewChange !== undefined && typeof onViewChange !== 'function')
        throw new TypeError('onViewChange must be a function');
}

export function assertFieldOptions(options: unknown): asserts options is FieldOptions<unknown> {
    assertSettings('field options', options);
    const { names, source, events } = options as FieldOptions<unknown>;
    if (names !== undefined && (!Array.isArray(names) || names.some((name) => typeof name !== 'string')))
        throw new TypeError('names must be an array of strings');
    if (events !== undefined && events !== 'native' && events !== 'manual')
        throw new TypeError("events must be 'native' or 'manual'");
    if (source !== undefined && (typeof source !== 'object' || source === null || typeof source.value !== 'function' || typeof source.baseline !== 'function'))
        throw new TypeError('source must provide value() and baseline()');
}

/** Controls that carry constraint validation for a managed text field. */
export type FieldControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export function isFieldControl(element: Element): element is FieldControl {
    return (
        element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement
    );
}

const NON_TEXT_INPUT_TYPES = new Set(['checkbox', 'radio', 'file', 'hidden', 'image', 'button', 'submit', 'reset']);

/** True for an `<input>` or `<textarea>` that edits text, the controls `ui-form` binds. */
export function isTextControl(element: Element): element is HTMLInputElement | HTMLTextAreaElement {
    if (element instanceof HTMLTextAreaElement) return true;
    return element instanceof HTMLInputElement && !NON_TEXT_INPUT_TYPES.has(element.type);
}

/** The first control in `form.elements` order whose validity is false. */
export function firstInvalid(form: HTMLFormElement): Element | null {
    for (const element of Array.from(form.elements)) {
        if ((element as HTMLInputElement).validity?.valid === false) return element;
    }
    return null;
}

export function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}

/** The server messages for a name in a snapshot (empty when absent). */
export function messagesFor(errors: ValidationErrors | undefined, name: string): string[] {
    if (!errors || !Object.hasOwn(errors, name)) return [];
    return asMessages(errors[name]);
}
