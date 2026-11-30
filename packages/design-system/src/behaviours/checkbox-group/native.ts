/**
 * Pure and native helpers for the checkbox-group family: option checks and the
 * structure scan (surface and items). No machine and no resources here.
 */
import { owned } from '../../internal/controller';
import type { CheckboxGroupOptions } from './types';

export interface Structure {
    readonly surface: HTMLElement;
    /** True when the root itself is the surface (the controller then writes role="group"). */
    readonly rootSurface: boolean;
    readonly items: HTMLInputElement[];
    /** A descriptive reason the structure cannot be managed, or null. */
    readonly problem: string | null;
}

/** Find the surface and the items of `root` and validate them (contract 2.3). */
export function scanStructure(root: HTMLElement): Structure {
    let problem: string | null = null;
    const fail = (message: string): void => {
        problem ??= message;
    };
    const markers = owned(root, '[data-ui-part="group"]');
    const fieldsets = owned(root, 'fieldset');
    let surface: HTMLElement = root;
    if (markers.length > 1) fail('Expected at most one group part in a checkbox group');
    else if (markers.length === 1 && markers[0]) surface = markers[0];
    else if (fieldsets.length > 1) fail('A checkbox group with several fieldsets needs one [data-ui-part="group"] marker');
    else if (fieldsets.length === 1 && fieldsets[0]) surface = fieldsets[0];
    const items: HTMLInputElement[] = [];
    const seen = new Set<string>();
    for (const element of owned(root, '[data-ui-part="item"]')) {
        if (!(element instanceof HTMLInputElement)) {
            fail(`A checkbox group item must be a native input, not <${element.localName}>`);
            continue;
        }
        if (element.type !== 'checkbox') {
            fail(`A checkbox group item cannot be type "${element.type}"; only type "checkbox" belongs to this family`);
            continue;
        }
        const value = element.getAttribute('value');
        if (value === null || value === '') {
            fail('A checkbox group item needs a non-empty value attribute');
            continue;
        }
        if (seen.has(value)) {
            fail(`Duplicate checkbox group item value "${value}"`);
            continue;
        }
        seen.add(value);
        items.push(element);
    }
    return { surface, rootSurface: surface === root, items, problem };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function assertCheckboxGroupOptions(options: unknown): asserts options is CheckboxGroupOptions {
    if (!isRecord(options)) throw new TypeError('Checkbox group options must be an object');
    for (const name of ['value', 'defaultValue', 'restoredValue']) {
        const list = options[name];
        if (list === undefined) continue;
        if (!Array.isArray(list) || list.some((member) => typeof member !== 'string'))
            throw new TypeError(`${name} must be an array of strings or undefined`);
    }
    for (const name of ['disabled', 'readOnly', 'required', 'invalid']) {
        const flag = options[name];
        if (flag !== undefined && typeof flag !== 'boolean') throw new TypeError(`${name} must be a boolean or undefined`);
    }
    const { validate, validationBehavior } = options;
    if (validate !== undefined && typeof validate !== 'function') throw new TypeError('validate must be a function');
    if (validationBehavior !== undefined && validationBehavior !== 'native' && validationBehavior !== 'aria')
        throw new TypeError("validationBehavior must be 'native' or 'aria'");
    for (const name of ['onValueRequest', 'onValueChange', 'onPressPhase']) {
        const fn = options[name];
        if (fn !== undefined && typeof fn !== 'function') throw new TypeError(`${name} must be a function`);
    }
}

export function reportHostError(element: Element, error: unknown): void {
    const view = element.ownerDocument.defaultView;
    if (view) view.reportError(error);
    else throw error;
}
