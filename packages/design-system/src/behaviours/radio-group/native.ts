/**
 * Pure and native helpers for the radio-group family: option checks and the
 * structure scan (surface, items, shared name). No machine and no resources here.
 */
import { owned } from '../../internal/controller';
import type { RadioGroupOptions } from './types';

export interface Structure {
    readonly surface: HTMLElement;
    /** True when the root itself is the surface. */
    readonly rootSurface: boolean;
    readonly items: HTMLInputElement[];
    /** The one shared name of the owned items, or null when there are no items. */
    readonly name: string | null;
    /** A descriptive reason the structure cannot be managed, or null. */
    readonly problem: string | null;
}

const OTHER_FAMILY: Readonly<Record<string, string>> = {
    checkbox: 'checkbox-group',
    text: 'text-field',
};

/** Find the surface and the items of `root` and validate them (contract 2.3). */
export function scanStructure(root: HTMLElement): Structure {
    let problem: string | null = null;
    const fail = (message: string): void => {
        problem ??= message;
    };
    const markers = owned(root, '[data-ui-part="group"]');
    const fieldsets = owned(root, 'fieldset');
    let surface: HTMLElement = root;
    if (markers.length > 1) fail('Expected at most one group part in a radio group');
    else if (markers.length === 1 && markers[0]) surface = markers[0];
    else if (fieldsets.length > 1) fail('A radio group with several fieldsets needs one [data-ui-part="group"] marker');
    else if (fieldsets.length === 1 && fieldsets[0]) surface = fieldsets[0];
    const items: HTMLInputElement[] = [];
    const seen = new Set<string>();
    let name: string | null = null;
    for (const element of owned(root, '[data-ui-part="radio"]')) {
        if (!(element instanceof HTMLInputElement)) {
            fail(`A radio group item must be a native input, not <${element.localName}>`);
            continue;
        }
        if (element.type !== 'radio') {
            const owner = OTHER_FAMILY[element.type];
            fail(
                `A radio group item cannot be type "${element.type}"; only type "radio" belongs to this family` +
                    (owner ? ` (${element.type} items belong to ${owner})` : ''),
            );
            continue;
        }
        const value = element.getAttribute('value');
        if (value === null || value === '') {
            fail('A radio group item needs a non-empty value attribute');
            continue;
        }
        if (seen.has(value)) {
            fail(`Duplicate radio group item value "${value}"`);
            continue;
        }
        const itemName = element.getAttribute('name') ?? '';
        if (itemName === '') {
            fail(`The radio group item "${value}" needs a non-empty name; the browser groups radios only by a shared name`);
            continue;
        }
        if (name !== null && itemName !== name) {
            fail(`Radio group items must share one name, but "${value}" is named "${itemName}" and the others "${name}"`);
            continue;
        }
        seen.add(value);
        name = itemName;
        items.push(element);
    }
    return { surface, rootSurface: surface === root, items, name, problem };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function assertRadioGroupOptions(options: unknown): asserts options is RadioGroupOptions {
    if (!isRecord(options)) throw new TypeError('Radio group options must be an object');
    for (const name of ['value', 'defaultValue', 'restoredValue']) {
        const value = options[name];
        if (value === undefined || value === null) continue;
        if (typeof value !== 'string') throw new TypeError(`${name} must be a string, null or undefined`);
    }
    if (options.orientation !== undefined && options.orientation !== 'vertical' && options.orientation !== 'horizontal')
        throw new TypeError("orientation must be 'vertical' or 'horizontal'");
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
