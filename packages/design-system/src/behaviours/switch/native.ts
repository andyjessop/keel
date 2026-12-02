/**
 * Pure and native helpers for the switch family: option checks and the
 * supported control. No machine and no resources here.
 */
import type { SwitchOptions } from './types';

/** A descriptive reason the element cannot be managed, or null. */
export function controlProblem(element: Element): string | null {
    if (!(element instanceof HTMLInputElement))
        return `The input part of a switch must be a native input, not <${element.localName}>`;
    if (element.type !== 'checkbox')
        return `The input part of a switch cannot be type "${element.type}"; only type "checkbox" belongs to this family`;
    return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function assertSwitchOptions(options: unknown): asserts options is SwitchOptions {
    if (!isRecord(options)) throw new TypeError('Switch options must be an object');
    const { validate, validationBehavior, onValueRequest, onValueChange, onPressPhase } = options;
    for (const name of ['checked', 'defaultChecked', 'disabled', 'readOnly', 'required', 'invalid']) {
        const flag = options[name];
        if (flag !== undefined && typeof flag !== 'boolean') throw new TypeError(`${name} must be a boolean or undefined`);
    }
    if (validate !== undefined && typeof validate !== 'function') throw new TypeError('validate must be a function');
    if (validationBehavior !== undefined && validationBehavior !== 'native' && validationBehavior !== 'aria')
        throw new TypeError("validationBehavior must be 'native' or 'aria'");
    for (const [name, fn] of [['onValueRequest', onValueRequest], ['onValueChange', onValueChange], ['onPressPhase', onPressPhase]] as const) {
        if (fn !== undefined && typeof fn !== 'function') throw new TypeError(`${name} must be a function`);
    }
}

export function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}
