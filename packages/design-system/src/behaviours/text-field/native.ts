/**
 * Pure and native helpers for the text-field family: option checks, the
 * supported control set, and the few native reads and writes (selection) that
 * the controller and its machine need. No machine and no resources here.
 */
import type { Selection, SelectionPlan } from './machine';
import type { TextFieldOptions } from './types';

/** Normalised `control.type` values this family manages. Every other type belongs to another family. */
export const SUPPORTED_TYPES: readonly string[] = ['text', 'search', 'url', 'tel', 'email', 'password'];

export type TextControl = HTMLInputElement | HTMLTextAreaElement;

/** True for a `<textarea>` or an `<input>` whose normalised type is a supported text type. */
export function isTextFieldControl(element: Element): element is TextControl {
    if (element instanceof HTMLTextAreaElement) return true;
    return element instanceof HTMLInputElement && SUPPORTED_TYPES.includes(element.type);
}

/** A descriptive reason a control cannot be managed, or null. */
export function controlProblem(element: Element): string | null {
    if (element instanceof HTMLTextAreaElement) return null;
    if (!(element instanceof HTMLInputElement))
        return `The input part of a text field must be a native input or textarea, not <${element.localName}>`;
    if (!SUPPORTED_TYPES.includes(element.type))
        return `The input part of a text field cannot be type "${element.type}"; that type belongs to another family (supported: ${SUPPORTED_TYPES.join(', ')}, textarea)`;
    return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function assertTextFieldOptions(options: unknown): asserts options is TextFieldOptions {
    if (!isRecord(options)) throw new TypeError('Text field options must be an object');
    const { value, defaultValue, disabled, readOnly, required, invalid, validate, validationBehavior, onValueRequest, onValueChange } = options;
    if (value !== undefined && typeof value !== 'string') throw new TypeError('value must be a string or undefined');
    if (defaultValue !== undefined && typeof defaultValue !== 'string') throw new TypeError('defaultValue must be a string or undefined');
    for (const [name, flag] of [['disabled', disabled], ['readOnly', readOnly], ['required', required], ['invalid', invalid]] as const) {
        if (flag !== undefined && typeof flag !== 'boolean') throw new TypeError(`${name} must be a boolean or undefined`);
    }
    if (validate !== undefined && typeof validate !== 'function') throw new TypeError('validate must be a function');
    if (validationBehavior !== undefined && validationBehavior !== 'native' && validationBehavior !== 'aria')
        throw new TypeError("validationBehavior must be 'native' or 'aria'");
    if (onValueRequest !== undefined && typeof onValueRequest !== 'function') throw new TypeError('onValueRequest must be a function');
    if (onValueChange !== undefined && typeof onValueChange !== 'function') throw new TypeError('onValueChange must be a function');
}

/** The selection of a control that supports it, or null (email, number and others have none). */
export function readSelection(control: TextControl): Selection | null {
    try {
        const start = control.selectionStart;
        if (start === null) return null;
        return { start, end: control.selectionEnd ?? start, direction: control.selectionDirection ?? 'none' };
    } catch {
        return null;
    }
}

/** Apply a selection plan to a focused control that supports selection. Never throws. */
export function applySelection(control: TextControl, plan: SelectionPlan): void {
    if (plan.kind === 'none') return;
    if (control.ownerDocument.activeElement !== control) return;
    try {
        if (plan.kind === 'restore') {
            if (!plan.selection) return;
            const length = control.value.length;
            const start = Math.min(plan.selection.start, length);
            const end = Math.min(plan.selection.end, length);
            control.setSelectionRange(start, end, plan.selection.direction);
        } else {
            const caret = Math.max(0, Math.min(control.value.length, control.value.length - plan.fromEnd));
            control.setSelectionRange(caret, caret);
        }
    } catch {
        // The control type has no selection API; the browser's caret stays.
    }
}

export function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}
