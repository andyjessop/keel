import type { Controller } from '../../internal/controller';
import type { ValidationBehavior } from '../../internal/field';

export type { ValidationBehavior };
export type ValidationErrors = Readonly<Record<string, string | readonly string[]>>;
export type ValidateResult = string | readonly string[] | boolean | null | undefined;

/** A plain snapshot of ValidityState (not the live object). */
export interface ValidityDetails {
    readonly badInput: boolean;
    readonly customError: boolean;
    readonly patternMismatch: boolean;
    readonly rangeOverflow: boolean;
    readonly rangeUnderflow: boolean;
    readonly stepMismatch: boolean;
    readonly tooLong: boolean;
    readonly tooShort: boolean;
    readonly typeMismatch: boolean;
    readonly valueMissing: boolean;
    readonly valid: boolean;
}

export interface ValidationResult {
    readonly isInvalid: boolean;
    readonly validationErrors: readonly string[];
    readonly validationDetails: ValidityDetails;
}

/** Per submitted name. `V` is string for native text controls. */
export interface FieldSettings<V = string> {
    validate?: (value: V) => ValidateResult;
    /** Controlled isInvalid. `undefined` means not controlled. */
    invalid?: boolean;
    /** Field override of the form's validation behaviour. */
    validationBehavior?: ValidationBehavior;
}

export interface FieldSource<V> {
    /** The accepted value used by validate(), empty and dirty. */
    value(): V;
    /** The reset baseline used by dirty. */
    baseline(): V;
    /** Default `Object.is`, with shallow comparison for arrays. */
    equals?(a: V, b: V): boolean;
    /** Default: nullish, '' or an empty array. A placeholder never matters. */
    isEmpty?(value: V): boolean;
}

/**
 * Group mode (form contract revision 2): one field over several native controls
 * (for example the items of a checkbox group).
 */
export interface FieldGroup {
    /** Receives `aria-invalid` and the owned `aria-labelledby`/`aria-describedby` tokens. The root or inside it. */
    readonly surface: HTMLElement;
    /** The current controls in tree order, re-read on every observation. May be empty. */
    items(): readonly (HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)[];
}

export interface FieldOptions<V = string> extends FieldSettings<V> {
    /** Group mode. Fixed for an attachment; changes in `update` are ignored. */
    group?: FieldGroup;
    /** Default `[control.name]` when non-empty. Server errors are looked up by every name. */
    names?: readonly string[];
    /** Default: the native control's value and defaultValue. */
    source?: FieldSource<V>;
    /** Default 'native'. 'manual' consumers call `edited()` and `commit()` themselves. */
    events?: 'native' | 'manual';
}

export interface FieldHandle<V = string> extends Controller<FieldOptions<V>> {
    /** Manual driver: a live edit happened (equivalent to a native `input` event). */
    edited: () => void;
    /** Manual driver or an extra signal: an accepted value was committed (equivalent to a native `change` event). */
    commit: () => void;
    /** Displayed validation. */
    validation: () => ValidationResult;
    readonly names: readonly string[];
}

export interface FormViewDescriptor {
    /** The host-content error part to render into. */
    readonly error: HTMLElement;
    readonly names: readonly string[];
    readonly isInvalid: boolean;
    readonly validationErrors: readonly string[];
    readonly validationDetails: ValidityDetails;
}

export interface ViewChange {
    readonly view: FormViewDescriptor;
    /** Monotonic within one live form owner, starts at 1. */
    readonly revision: number;
    readonly reason: ViewReason;
}

export type ViewReason =
    | 'attach'
    | 'edit'
    | 'commit'
    | 'invalid'
    | 'submit'
    | 'server-errors'
    | 'reset'
    | 'options'
    | 'refresh';

export interface FormOptions {
    /** Default 'native'. */
    validationBehavior?: ValidationBehavior;
    validationErrors?: ValidationErrors | null;
    fields?: Readonly<Record<string, FieldSettings>>;
    /** Direct attachment; the element replaces it with `ui-view-change`. */
    onViewChange?: (change: ViewChange) => void;
}

export interface FormHandle extends Controller<FormOptions> {
    refresh: (argument?: { viewRevision?: number }) => void;
    /** Displayed validation of the first managed field with this name, or null. */
    validation: (name: string) => ValidationResult | null;
    /** The server snapshot minus the names whose display has been cleared. */
    remainingServerErrors: () => ValidationErrors;
}
