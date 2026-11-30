/**
 * Pure model of the ComboBox family: option checks, value normalisation, the
 * filter, labels and the hidden-input plan. No DOM access and no machine.
 */
import type { ComboBoxKeyInput, ComboBoxOptions, ComboBoxValueInput, SelectionMode } from './types';

export class ComboBoxStructureError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ComboBoxStructureError';
    }
}

export interface Entry {
    readonly key: string;
    readonly label: string;
    readonly disabled: boolean;
}

export function normaliseKey(raw: unknown): string {
    if (typeof raw === 'string') {
        if (raw === '') throw new TypeError('A combobox key must not be the empty string');
        return raw;
    }
    if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
    throw new TypeError(`A combobox key must be a string or a finite number, not ${typeof raw}`);
}

export function normaliseValue(mode: SelectionMode, raw: ComboBoxValueInput | undefined): readonly string[] {
    if (raw === undefined || raw === null) return [];
    if (Array.isArray(raw)) {
        const keys: string[] = [];
        for (const item of raw as readonly unknown[]) {
            const key = normaliseKey(item);
            if (!keys.includes(key)) keys.push(key);
        }
        return mode === 'single' ? keys.slice(0, 1) : keys;
    }
    return [normaliseKey(raw)];
}

export const publicValue = (mode: SelectionMode, keys: readonly string[]): string | null | string[] => (mode === 'single' ? (keys[0] ?? null) : [...keys]);
export const sameKeys = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((key, index) => key === b[index]);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const POPOVER_KEYS = ['placement', 'offset', 'crossOffset', 'containerPadding', 'shouldFlip', 'maxHeight', 'boundaryElement', 'shouldUpdatePosition', 'skipAnimation'];

export function assertComboBoxOptions(options: unknown): asserts options is ComboBoxOptions {
    if (!isRecord(options)) throw new TypeError('ComboBox options must be an object');
    const o = options;
    const oneOf = (name: string, list: readonly string[]): void => {
        if (o[name] !== undefined && !list.includes(o[name] as string)) throw new TypeError(`${name} must be one of ${list.join(', ')}`);
    };
    oneOf('selectionMode', ['single', 'multiple']);
    oneOf('validationBehavior', ['native', 'aria']);
    oneOf('formValue', ['key', 'text']);
    oneOf('menuTrigger', ['input', 'focus', 'manual']);
    oneOf('filter', ['host', 'contains']);
    oneOf('result', ['none', 'success', 'error', 'cancelled']);
    const mode: SelectionMode = o['selectionMode'] === 'multiple' ? 'multiple' : 'single';
    for (const name of ['value', 'defaultValue'] as const) normaliseValue(mode, o[name] as ComboBoxValueInput | undefined);
    for (const name of ['selectedKey', 'defaultSelectedKey'] as const) if (o[name] !== undefined && o[name] !== null) normaliseKey(o[name]);
    for (const name of ['restoredValue', 'restoredBaseline'] as const) if (o[name] !== undefined) normaliseValue('multiple', o[name] as ComboBoxValueInput);
    const disabledKeys = o['disabledKeys'];
    if (disabledKeys !== undefined) {
        if (typeof disabledKeys === 'string' || typeof (disabledKeys as Iterable<unknown>)?.[Symbol.iterator] !== 'function') throw new TypeError('disabledKeys must be an iterable of keys');
        for (const key of disabledKeys as Iterable<unknown>) normaliseKey(key);
    }
    for (const name of ['disabled', 'readOnly', 'required', 'invalid', 'allowsCustomValue', 'allowsEmptyCollection', 'shouldFocusWrap', 'autoFocus', 'loading', 'stale'] as const) {
        if (o[name] !== undefined && typeof o[name] !== 'boolean') throw new TypeError(`${name} must be a boolean or undefined`);
    }
    for (const name of ['name', 'form', 'inputValue', 'defaultInputValue', 'valuePlaceholder', 'restoredInputValue'] as const) {
        if (o[name] !== undefined && typeof o[name] !== 'string') throw new TypeError(`${name} must be a string or undefined`);
    }
    for (const name of ['validate', 'defaultFilter', 'onValueRequest', 'onValueChange', 'onInputRequest', 'onOpenChange', 'onLoadMore', 'onViewChange'] as const) {
        if (o[name] !== undefined && typeof o[name] !== 'function') throw new TypeError(`${name} must be a function or undefined`);
    }
    const offset = o['scrollOffset'];
    if (offset !== undefined && (typeof offset !== 'number' || !Number.isFinite(offset) || offset < 0)) throw new TypeError('scrollOffset must be a finite number of at least 0');
    const popover = o['popover'];
    if (popover !== undefined) {
        if (!isRecord(popover)) throw new TypeError('popover must be an object');
        for (const key of Object.keys(popover)) if (!POPOVER_KEYS.includes(key)) throw new TypeError(`popover.${key} is not a supported popover setting`);
    }
    if (o['messages'] !== undefined && !isRecord(o['messages'])) throw new TypeError('messages must be an object');
}

export interface Resolved {
    readonly mode: SelectionMode;
    readonly value: readonly string[] | undefined;
    readonly defaultValue: readonly string[] | undefined;
    readonly disabledKeys: ReadonlySet<string>;
    readonly controlledQuery: boolean;
    readonly custom: boolean;
    readonly textMode: boolean;
    readonly menuTrigger: 'input' | 'focus' | 'manual';
    readonly builtInFilter: boolean;
}

export function resolveOptions(options: ComboBoxOptions): Resolved {
    const mode: SelectionMode = options.selectionMode === 'multiple' ? 'multiple' : 'single';
    const aliasValue = mode === 'single' ? options.selectedKey : undefined;
    const aliasDefault = mode === 'single' ? options.defaultSelectedKey : undefined;
    const rawValue = options.value !== undefined ? options.value : (aliasValue as ComboBoxValueInput | undefined);
    const rawDefault = options.defaultValue !== undefined ? options.defaultValue : (aliasDefault as ComboBoxValueInput | undefined);
    const custom = options.allowsCustomValue === true;
    return {
        mode,
        value: rawValue === undefined ? undefined : normaliseValue(mode, rawValue),
        defaultValue: rawDefault === undefined ? undefined : normaliseValue(mode, rawDefault),
        disabledKeys: new Set([...(options.disabledKeys ?? [])].map((key: ComboBoxKeyInput) => normaliseKey(key))),
        controlledQuery: options.inputValue !== undefined,
        custom,
        textMode: custom || options.formValue === 'text',
        menuTrigger: options.menuTrigger ?? 'input',
        builtInFilter: typeof options.defaultFilter === 'function' || options.filter === 'contains',
    };
}

// ---------------------------------------------------------------------------
// filter (source useFilter)
// ---------------------------------------------------------------------------

export interface Filter {
    startsWith: (string: string, substring: string) => boolean;
    endsWith: (string: string, substring: string) => boolean;
    contains: (string: string, substring: string) => boolean;
}

/** Collator-based string matching, NFC-normalised, an empty substring always matches (source `useFilter`). */
export function createFilter(locale: string, options: Intl.CollatorOptions = { sensitivity: 'base' }): Filter {
    let collator: Intl.Collator;
    try {
        collator = new Intl.Collator(locale, { usage: 'search', ...options });
    } catch {
        collator = new Intl.Collator('en-US', { usage: 'search', ...options });
    }
    return {
        startsWith(string, substring) {
            if (substring.length === 0) return true;
            const s = string.normalize('NFC');
            const t = substring.normalize('NFC');
            return collator.compare(s.slice(0, t.length), t) === 0;
        },
        endsWith(string, substring) {
            if (substring.length === 0) return true;
            const s = string.normalize('NFC');
            const t = substring.normalize('NFC');
            return collator.compare(s.slice(-t.length), t) === 0;
        },
        contains(string, substring) {
            if (substring.length === 0) return true;
            const s = string.normalize('NFC');
            const t = substring.normalize('NFC');
            for (let scan = 0; scan + t.length <= s.length; scan++) if (collator.compare(t, s.slice(scan, scan + t.length)) === 0) return true;
            return false;
        },
    };
}

export function formatList(locale: string, labels: readonly string[]): string {
    if (labels.length === 0) return '';
    if (labels.length === 1) return labels[0] as string;
    try {
        return new Intl.ListFormat(locale, { type: 'conjunction', style: 'long' }).format(labels);
    } catch {
        return new Intl.ListFormat('en-US', { type: 'conjunction', style: 'long' }).format(labels);
    }
}

/** The highlight target on an observed open (contract 7.3). */
export function focusTarget(entries: readonly Entry[], selected: readonly string[], strategy: 'first' | 'last' | null): string | null {
    for (const key of selected) {
        const entry = entries.find((candidate) => candidate.key === key);
        if (entry && !entry.disabled) return entry.key;
    }
    if (strategy === null) return null;
    const enabled = entries.filter((entry) => !entry.disabled);
    return (strategy === 'last' ? enabled.at(-1) : enabled[0])?.key ?? null;
}

export interface CommitInput {
    readonly custom: boolean;
    readonly mode: SelectionMode;
    readonly value: readonly string[];
    readonly label: string;
    readonly query: string;
}
export type CommitDecision = { kind: 'none' } | { kind: 'revert'; text: string } | { kind: 'custom' };

/** The blur rule and the Enter rule (contract 6.3). */
export function commitDecision(c: CommitInput): CommitDecision {
    if (c.query === c.label) return { kind: 'none' };
    if (c.custom) return { kind: 'custom' };
    return { kind: 'revert', text: c.label };
}
